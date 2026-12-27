# Resolving an update that conflicts

For the agent that `scripts/custom-frontend/update.sh` starts when a T3 Code release does not merge
cleanly. The aim is a build that has everything new in T3 Code and everything this fork adds, and
that looks like one app.

## 1. Merge

1. Read [AGENTS.md](../../AGENTS.md) and [design.md](./design.md). Check `git status` and recent
   commits. If the checkout holds someone else's unfinished work, leave it alone and say so.
2. Commit nothing before the merge: the updater starts another chat for every new commit that still
   conflicts. It already saved a `recovery/` branch.
3. Merge the release tag into the fork's branch as a normal merge commit. Never rebase it.
4. Adopt upstream's new structure and move this fork's changes into it. Don't keep a parallel copy of
   code upstream moved or replaced. Never let a customization disappear silently: if upstream now does
   the same thing, use theirs and say so.

## 2. Make what is new fit

Look at every web surface the release added or changed, not only the files that conflicted, and bring
what differs in line with [design.md](./design.md). Keep these changes small and in commits of their
own after the merge. Leave behavior as upstream made it, and don't add features.

## 3. Check

- `vp run check` on the files you touched, the web typecheck, and focused tests for every file you
  ported. Compare a failure with the commit before the merge, and say which ones were there already.
- Render what conflicted and what you restyled, in light and dark, hover and motion included. Look at
  the pictures frame by frame. In a browser test, apply the theme the way the app does: the `.dark`
  class alone changes nothing. Something that looks off is not done, even when the tests pass.

## 4. Install, then push

1. Commit, leaving the checkout clean: conventional messages, no AI attribution.
2. Run `update.sh --force` from `~/Library/Application Support/T3 Code Custom Frontend`. It returns
   at once if another update holds the lock, so confirm in `~/Library/Logs/t3code-custom-frontend.log`
   that your commit was built. The app window reloads; the app and its agents keep running.
3. Push the fork's branch, only to the remote your prompt names and only once the build is installed.
   No force push, no pull request, and nothing to `upstream`.

Stop and ask only when keeping a customization and taking the new feature truly exclude each other, or
when something would be lost. Otherwise decide, and explain it in the report.

## 5. Report

Short and plain: what is new in T3 Code, what was kept, what was restyled, how it was checked, the
commit that was pushed, and anything you could not verify.

## Building into a folder by hand

If the desktop app loads a frontend folder directly, `scripts/custom-frontend/build.sh` rebuilds it
once, without the updater. Merge the installed release first, then run:

```sh
scripts/custom-frontend/build.sh
```

It installs into the sibling `<repo>-build` folder, or the one given with `--target DIR`, and the app
reloads. The build it replaces stays in `<folder>.prev`; `--rollback` swaps the two. `--force` builds
when the installed release isn't merged yet, but does not skip the typecheck. `--help` lists the rest.

## Rebuilding from the app's notice

When the installed app is newer than the build, a hammer button appears above Settings, and its
popup offers **Rebuild**. It starts an agent in this checkout with the model picked there. For that
agent:

1. Keep a task list with these four steps, since the popup shows it: merge the nightly, resolve
   conflicts, run checks, build and install.
2. Check that the checkout is clean and on the fork's branch. If it holds unfinished work, stop and ask.
3. Fetch the release tag from `upstream` and merge it in a sibling worktree, following "Merge" and
   "Check" above. The app shows the old build meanwhile. Don't restyle new features yet: they are
   the person's choice, below.
4. Compare the two releases' web UI and list what someone can see or use differently. Leave out
   fixes nobody would notice. The list may be empty.
5. Fast-forward the fork's branch, run `vp i`, then
   `scripts/custom-frontend/build.sh --ui-changes N`, where N is the length of that list. The app
   reloads by itself.
6. Push the fork's branch to `origin`, without force, and remove the worktree.

### Explore the new UI

If the list isn't empty, go through it in the same thread, after the build is installed. For each
change, say what it does, where to try it and how it could fit [design.md](./design.md), with a
picture when it helps. Then ask with your question tool, one question for each change:

- **Keep as is**
- **Fit my design**, and how
- **Leave out**

Put your suggestion first. Make the chosen changes in commits of their own, check and render them,
and run `build.sh` once more. A choice that later updates should follow goes into the table in
design.md, in the same commit; so does anything left out, so it stays out.
