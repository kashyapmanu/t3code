---
name: rebuild-custom-frontend
description: Update this fork to the installed T3 Code nightly and also check better t3 remote, then rebuild, install and push the custom frontend. Use only when the person asks to rebuild or update their custom frontend.
disable-model-invocation: true
---

# Rebuild the custom frontend

Read the two versions from the repo root:

```sh
app=$(defaults read "${T3CODE_APP:-/Applications/T3 Code (Nightly).app}/Contents/Info" CFBundleShortVersionString)
build=$(plutil -extract version raw "$(pwd -P)-build/build-info.json")
echo "app: $app, custom frontend: $build"
```

If a version can't be read, say so and stop. If the app is not newer than the custom frontend, say
that it is up to date and stop, unless the person asked to rebuild anyway.

Otherwise this is the person's request:

> The T3 Code app is now `$app`, and my custom frontend was built for `$build`. Update my fork and
> rebuild it.
>
> Follow "Rebuilding with the skill" in
> [docs/custom-frontend/updating.md](../../../docs/custom-frontend/updating.md) step by step. You
> have my go-ahead to merge the release, resolve conflicts, commit, build, install and push the
> fork's branch to origin.
>
> Then go through the new UI with me, as that section describes.

Also go through the better t3 code from which I made a fork of this custom frontend and lets change useful changes from there also based on our taste.

Anything the person adds when they run the skill comes on top of this.
