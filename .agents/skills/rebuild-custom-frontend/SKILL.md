---
name: rebuild-custom-frontend
description: Rebuild and update this fork's custom frontend for the installed T3 Code nightly, then review the Better T3 fork for frontend-only changes worth porting. Use only when the person asks to rebuild or update their custom frontend.
disable-model-invocation: true
---

# Rebuild the custom frontend

Anything the person adds when they run the skill comes on top of this.

## 1. Read the versions

From the repo root:

```sh
app=$(defaults read "${T3CODE_APP:-/Applications/T3 Code (Nightly).app}/Contents/Info" CFBundleShortVersionString)
build=$(plutil -extract version raw "$(pwd -P)-build/build-info.json")
echo "app: $app, custom frontend: $build"
```

If a version can't be read, say which one and why, and stop.

## 2. Pick what to run

- **The app is newer, or the person asked to rebuild anyway:** step 3, then step 4.
- **Otherwise:** say the custom frontend is up to date, then go straight to step 4.

## 3. Update and rebuild

This is the person's request:

> The T3 Code app is now `$app`, and my custom frontend was built for `$build`. Update my fork and
> rebuild it.
>
> Follow "Rebuilding with the skill" in
> [docs/custom-frontend/updating.md](../../../docs/custom-frontend/updating.md) step by step. You
> have my go-ahead to merge the release, resolve conflicts, commit, build, install and push the
> fork's branch to origin.
>
> Then go through the new UI with me, as that section describes.

## 4. Review Better T3

Follow "Reviewing Better T3" in
[docs/custom-frontend/updating.md](../../../docs/custom-frontend/updating.md). The person picks
what to port. You have their go-ahead to commit, build, install and push those picks and the review
mark to origin.
