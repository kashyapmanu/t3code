#!/bin/bash
# Builds the web UI into a folder that the stock desktop app loads. Runs once, on macOS.
set -euo pipefail
unset CDPATH

usage() {
  cat <<'HELP'
Usage: build.sh [--target DIR] [--force] [--ui-changes N]
       build.sh --rollback [--target DIR]

Builds apps/web for the installed T3 Code app and installs it into DIR
(default: <repo>-build). The build it replaces is kept in DIR.prev.

  --target DIR  install into (or roll back) DIR
  --force       build even if the installed release isn't merged into HEAD
  --ui-changes N  let the app offer to explore N visible changes
  --rollback    swap DIR with DIR.prev
  --help        show this help

T3CODE_APP names the app (default: /Applications/T3 Code (Nightly).app).
HELP
}

die() {
  echo "build.sh: $*" >&2
  exit 1
}

repo=$(cd "$(dirname "$0")/../.." && pwd -P)
target="$repo-build"
force=0
rollback=0
ui_changes=0
while [ $# -gt 0 ]; do
  case "$1" in
    --target)
      [ $# -ge 2 ] || die "--target needs a folder"
      target=$2
      shift
      ;;
    --force) force=1 ;;
    --ui-changes)
      [[ ${2:-} =~ ^[0-9]+$ ]] || die "--ui-changes needs a number"
      ui_changes=$2
      shift
      ;;
    --rollback) rollback=1 ;;
    -h | --help)
      usage
      exit 0
      ;;
    *) die "unknown argument: $1 (see --help)" ;;
  esac
  shift
done

staging=
saved=
installing=0
cleanup() {
  [ "$installing" = 0 ] ||
    echo "build.sh: install didn't finish; run again, or use --rollback" >&2
  [ -z "$staging" ] || rm -rf "$staging"
  [ -z "$saved" ] || rm -rf "$saved"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

# Physical path, so that symlinks and .. can't disguise a dangerous target.
[ -n "$target" ] || die "the target folder is empty"
while [ "$target" != / ] && [ "${target%/}" != "$target" ]; do target=${target%/}; done
if [ -d "$target" ]; then
  target=$(cd -- "$target" && pwd -P)
else
  [ ! -e "$target" ] && [ ! -L "$target" ] || die "target is not a folder: $target"
  name=$(basename -- "$target")
  [ "$name" != . ] && [ "$name" != .. ] || die "target can't end in . or .."
  parent=$(dirname -- "$target")
  [ -d "$parent" ] || die "parent folder doesn't exist: $parent"
  parent=$(cd -- "$parent" && pwd -P)
  target="${parent%/}/$name"
fi
[ "$target" != / ] || die "refusing to use / as the target"
# -ef compares the folders themselves, which also covers a case-insensitive disk.
for protected in "$HOME" "$repo"; do
  path=$protected
  while :; do
    [ ! "$target" -ef "$path" ] || die "refusing to use $target: it is, or contains, $protected"
    [ "$path" != / ] && [ "$path" != . ] || break
    path=$(dirname -- "$path")
  done
done

prev="$target.prev"
# Present while the target is being written; a leftover means it may be half installed.
marker="$target.installing"

is_build() { [ -f "$1/index.html" ] && [ -d "$1/assets" ]; }
is_empty() { [ -z "$(/bin/ls -A "$1" | grep -vx .DS_Store || true)" ]; }
check_folder() {
  [ ! -L "$1" ] || die "$1 is a symlink"
  [ -e "$1" ] || return 0
  [ -d "$1" ] || die "$1 is not a folder"
  is_empty "$1" || is_build "$1" || die "$1 is not empty and doesn't look like a frontend build"
}
[ -f "$marker" ] || check_folder "$target"
check_folder "$prev"

# Copies a sibling of the target, to become the previous copy.
save_target() {
  saved=$(mktemp -d "$target.tmp.XXXXXX")
  rsync -a --exclude='*.map' "$target/" "$saved/"
}
keep_saved_as_prev() {
  rm -rf "$prev"
  mv "$saved" "$prev"
  saved=
}

# The app reloads when index.html changes, so it lands after the files it names and
# before the files only the old one named are removed.
install_build() {
  local from=$1
  installing=1
  touch "$marker"
  mkdir -p "$target"
  rsync -a --exclude='*.map' --exclude=/index.html "$from/" "$target/"
  cp -p "$from/index.html" "$target/.index.html.new"
  mv -f "$target/.index.html.new" "$target/index.html"
  rsync -a --delete --exclude='*.map' --exclude=/index.html "$from/" "$target/"
  find "$target" -type f -name '*.map' -delete
  rm -f "$marker"
  installing=0
}

if [ "$rollback" = 1 ]; then
  is_build "$prev" || die "no previous build at $prev"
  # A half-installed target isn't worth keeping; leave the previous copy where it is.
  if [ ! -f "$marker" ] && [ -f "$target/index.html" ]; then save_target; fi
  install_build "$prev"
  [ -z "$saved" ] || keep_saved_as_prev
  echo "Rolled back $target"
  exit 0
fi

app=${T3CODE_APP:-"/Applications/T3 Code (Nightly).app"}
version=$(defaults read "$app/Contents/Info" CFBundleShortVersionString 2>/dev/null) ||
  die "can't read the app version from $app (set T3CODE_APP)"
tag="v$version"
if [ "$force" = 0 ]; then
  git -C "$repo" rev-parse -q --verify "refs/tags/$tag^{commit}" >/dev/null ||
    die "tag $tag is missing: fetch and merge the $version release first, or use --force"
  git -C "$repo" merge-base --is-ancestor "$tag" HEAD ||
    die "$tag isn't merged into HEAD: merge the release first, or use --force"
fi
commit=$(git -C "$repo" rev-parse HEAD)
status=$(git --no-optional-locks -C "$repo" status --porcelain)

if ! command -v vp >/dev/null 2>&1 && [ -f "$HOME/.config/vite-plus/env" ]; then
  # shellcheck source=/dev/null
  . "$HOME/.config/vite-plus/env"
fi
command -v vp >/dev/null 2>&1 || die "vp not found: see docs/operations/00_development.md"
tsc="$repo/node_modules/.bin/effect-tsgo"
[ -x "$tsc" ] || die "dependencies are missing: run vp i in $repo"

# Read as data, never sourced. Only the app's own variable names are accepted.
env_line='^(T3CODE|VITE)_[A-Z0-9_]*='
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%$'\r'}
  [[ $line =~ $env_line ]] || continue
  key=${line%%=*}
  value=${line#*=}
  case "$value" in
    \"*\") value=${value#\"} value=${value%\"} ;;
    \'*\') value=${value#\'} value=${value%\'} ;;
    *)
      value=${value%%[[:space:]]#*}
      value=${value%"${value##*[![:space:]]}"}
      ;;
  esac
  export "$key=$value"
done <"$repo/.env.example"

# A baked-in origin breaks the frontend, and vite.config.ts also reads these from .env files.
for file in "$repo"/.env "$repo"/.env.local "$repo"/apps/web/.env*; do
  [ -f "$file" ] || continue
  ! grep -qE '^[[:space:]]*(export[[:space:]]+)?VITE_(HTTP|WS)_URL[[:space:]]*=' "$file" ||
    die "remove VITE_HTTP_URL and VITE_WS_URL from $file"
done
unset VITE_HTTP_URL VITE_WS_URL NODE_ENV T3CODE_BUILT_DEV T3CODE_SINGLE_ORIGIN_DEV
# The app's Rebuild button starts its agent in the main checkout, also when a worktree built this.
main_checkout=$(git -C "$repo" worktree list --porcelain | sed -n '1s/^worktree //p')
export VITE_CUSTOM_FRONTEND_REPO="$main_checkout" VITE_CUSTOM_FRONTEND_UI_CHANGES="$ui_changes"
export APP_VERSION="$version" VITE_RELEASE_CHANNEL=nightly T3CODE_WEB_SOURCEMAP=0

cd "$repo"
echo "Typechecking apps/web"
"$tsc" tsrs -p apps/web/tsconfig.json --noEmit || die "typecheck failed; $target is unchanged"

staging=$(mktemp -d "${TMPDIR:-/tmp}/t3code-frontend.XXXXXX")
echo "Building $version"
(cd apps/web && vp build --outDir "$staging" --emptyOutDir) || die "build failed; $target is unchanged"
is_build "$staging" || die "the build produced no frontend; $target is unchanged"
[ "$(git rev-parse HEAD)" = "$commit" ] || die "HEAD changed during the build; run again"

dirty=false
[ -z "$status$(git --no-optional-locks status --porcelain)" ] || dirty=true
printf '{\n  "commit": "%s",\n  "version": "%s",\n  "builtAt": "%s",\n  "dirty": %s\n}\n' \
  "$commit" "$version" "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$dirty" >"$staging/build-info.json"
# mktemp makes the folder private, and rsync would carry that over to the target.
chmod 755 "$staging"

if [ ! -f "$marker" ] && [ -f "$target/index.html" ]; then
  save_target
  keep_saved_as_prev
fi
install_build "$staging"
echo "Installed $version (${commit:0:10}, dirty: $dirty) into $target"
