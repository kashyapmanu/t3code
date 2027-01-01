> [!NOTE]
> **This is a personal fork built on [Better T3](https://github.com/paolo-auletta/better-t3) by
> [Paolo Auletta](https://github.com/paolo-auletta).** Better T3's interface design and code are Paolo's
> work, merged here with the original commit history. It is based on
> [T3 Code](https://github.com/pingdotgg/t3code) by T3 Tools, Inc. This fork is unofficial, and neither
> Paolo nor T3 Tools makes, supports or endorses it. The rest of this README is from Better T3, and
> its install steps install Paolo's version, not this fork.

<p align="center">
  <img src="./.github/readme/better-t3/logo.svg" width="112" height="112" alt="" />
</p>

<h1 align="center">Better T3</h1>

<p align="center">A calmer interface for the T3 Code desktop app on the Mac.</p>

<p align="center">
  <a href="#install"><strong>Install</strong></a> ·
  <a href="#whats-different">What's different</a> ·
  <a href="#credits">Credits</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/hero-dark.webp" />
  <img src="./.github/readme/better-t3/hero-light.webp" width="100%" alt="A finished chat in front of a planet. The answer, with a poster of a full moon, is in the middle, chats are grouped by status on the left, and a card on the right shows the branch, changes, subagents, usage limits and how busy the computer is" />
</picture>

<p align="center">
  <strong>Unofficial.</strong> A personal fork based on the
  <a href="https://github.com/pingdotgg/t3code">T3 Code source code</a>.<br />
  It is not made, supported, or endorsed by T3 Tools, Inc.
</p>

Better T3 changes how the app looks and reads. The app itself, its server, your chats, and your agents stay exactly as they are, and **⇧⌘F** by default on a Mac, or **View → Restore Bundled Frontend** anywhere, takes you back to the standard interface.

## What's different

### A sidebar sorted by what matters

Chats that need you come first, then your groups, then the ones at work, then the idle ones. Each row leads with its title, and one small mark says how it is going. If you prefer project folders, turn on **Boring sidebar** in Settings → Sidebar. Needs you and Working can stay above them.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/sidebar-dark.webp" />
  <img src="./.github/readme/better-t3/sidebar-light.webp" width="100%" alt="The same chats in three sidebars. In standard T3 Code each row has the project first, then the title, then the computer. In Better T3 each row has the title first, under Needs you, Groups, Working and Idle. By folder, Needs you and Working stay on top and the other chats sit under their project" />
</picture>

### Point at what you mean

Press **⌥⌘C**, draw a box on a picture, a PDF, or an HTML preview, and say what you want. It goes straight into your message.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/capture-dark.webp" />
  <img src="./.github/readme/better-t3/capture-light.webp" width="100%" alt="A poster open beside a chat. A box is drawn around its small moon, with the comment: Make the moon much bigger" />
</picture>

### Drag anything into your message

If you can see it, you can drag it: a file in an answer, a chat, a subagent, a pull request, or a link. It becomes a reference the agent can follow.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/drag-dark.webp" />
  <img src="./.github/readme/better-t3/drag-light.webp" width="100%" alt="A subagent being dragged over the chat. A chip with its name is on its way, and a label says Drop to add to your message" />
</picture>

### Subagents and side chats open beside you

Click one, and it opens next to the chat you are in. Files, pictures, and documents open there too, as tabs that all look alike.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/side-dark.webp" />
  <img src="./.github/readme/better-t3/side-light.webp" width="100%" alt="A chat on the left and one of its subagents open in the side panel on the right" />
</picture>

### One answer at a time

You read the answer. Everything the agent said and did on the way there is one line above it, a click away.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/updates-dark.webp" />
  <img src="./.github/readme/better-t3/updates-light.webp" width="100%" alt="The line above an answer, opened: short updates and the commands the agent ran, with the final answer below" />
</picture>

### Horizon, a quiet look

Horizon is the new default theme. It is black, white and gray, so the color that is left means something. Use it light or dark, plain or with a planet behind the chat. Text is set in Geist Mono. Every other theme and font is still there.

<img src="./.github/readme/better-t3/horizon.webp" width="100%" alt="A new chat on the Planet version of Horizon, split down the middle: light on the left, dark on the right" />

### Limits you can read at a glance

**Simple** shows what you have left and when it resets, with a thin line where an even pace would put you. **Detailed** draws the week so far and where it is heading.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/usage-dark.webp" />
  <img src="./.github/readme/better-t3/usage-light.webp" width="100%" alt="The usage page, with session and weekly limit bars made of small squares, for Claude and Codex" />
</picture>

### See where your usage goes

Usage is a full page. It opens on what each day cost, or how many tokens it used, split by agent. Below the chart are the same numbers by type, by model and by day. Pick your own range of dates, or switch to shares with the **%** button.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/usage-dark.webp" />
  <img src="./.github/readme/better-t3/usage-light.webp" width="100%" alt="The Usage page: a total cost for 30 days, a bar for each day split between Claude Code and Codex, and a breakdown by model" />
</picture>

### Settings with room to breathe

Settings is a full page, and every setting says what it does. Choose the interface font in Settings → Appearance.

### Arrange it your way

Keep pages in a rounded card, or run them to the edge. Put the page links at the bottom of the sidebar, or in a narrow column on its left.

### Pick the right voice model

Compare every transcription model by accuracy, speed and size in Settings → Voice, sort them, and download the one you want.

### Quotes that stay out of the way

Select part of an answer, press **Cite**, and add a note. Do it as often as you need, then send. The quote looks the same in the chat as it did while you typed it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/quotes-dark.webp" />
  <img src="./.github/readme/better-t3/quotes-light.webp" width="100%" alt="A sent message with two quotes in purple, each followed by a short note" />
</picture>

### And the small things

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/marks-dark.webp" />
        <img src="./.github/readme/better-t3/marks-light.webp" width="100%" alt="Ten small dot marks with their names. Thinking, searching, running a command, editing and waiting are moving. Done, failed, asking you, side chat and merged back are still" />
      </picture>
      <br /><strong>One set of dot marks</strong><br />
      Each kind of work has its own mark, which moves while the agent works and settles when it is done.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/mosaic-dark.webp" />
        <img src="./.github/readme/better-t3/mosaic-light.webp" width="100%" alt="A poster of a full moon over mountains, appearing out of small squares" />
      </picture>
      <br /><strong>Pictures arrive in squares</strong><br />
      While an agent makes a picture, or one is slow to load, you see it come together.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/details-dark.webp" />
        <img src="./.github/readme/better-t3/details-light.webp" width="100%" alt="Two details cards: one for a chat with two running subagents and a side chat, and a shorter one for a chat without any" />
      </picture>
      <br /><strong>A details card that says only what matters</strong><br />
      The branch, its changes, your limits and how busy the computer is, plus a line for subagents and side chats when a chat has some.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/colors-dark.webp" />
        <img src="./.github/readme/better-t3/colors-light.webp" width="100%" alt="A message with two chat names in purple, and an answer with two file names in blue and a skill in orange" />
      </picture>
      <br /><strong>Three colors for references</strong><br />
      Files are blue, conversations are purple, and tools are orange, so you can tell what a name is before you read it.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/notices-dark.webp" />
        <img src="./.github/readme/better-t3/notices-light.webp" width="100%" alt="The pill above the message box, opened: it lists the two subagents the chat is waiting on, how long each has worked, and a Stop button" />
      </picture>
      <br /><strong>One pill for everything</strong><br />
      What the agent does or waits for, a usage limit, and a changed branch take turns in the same pill, above the message box. What is behind it is one click away.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/better-t3/github-dark.webp" />
        <img src="./.github/readme/better-t3/github-light.webp" width="100%" alt="A contribution calendar with a total of 1,284, above the links for settings, pull requests and usage" />
      </picture>
      <br /><strong>Your GitHub year</strong><br />
      Your contributions sit at the bottom of the sidebar with the total for the year, and you can turn them off.
    </td>
  </tr>
</table>

A few more:

- Charts and pictures are smooth. If you like dots, turn them on in Settings → Appearance → Dithering.
- Usage opens as a full page, and you can pick your own range of dates.
- When the sidebar is closed, its button counts the chats that finished or need you.
- With T3 Code's thread groups turned on, each group folds under its name in the sidebar.
- When the agent needs an answer, it asks right above the message box. Pick one with a click or a shortcut, or type your own.
- Canceling a voice recording of 10 seconds or more asks you first.

Everything else comes from T3 Code: Claude Code, Codex, and other agents in one place, on your own subscriptions, with Git built in. The [docs](./docs/README.md) cover it.

## Install

You need a Mac with [T3 Code (Nightly)](https://t3.codes/download), updated to the latest version. A custom frontend runs with your desktop permissions, so install it only if you trust this code.

The easiest way is to ask an agent. Paste this into a chat:

```text
Install Better T3 by following
https://github.com/paolo-auletta/better-t3/blob/my-frontend/docs/custom-frontend/agent-install.md
```

To do it yourself:

```bash
mkdir -p ~/Developer
git clone --branch my-frontend https://github.com/paolo-auletta/better-t3.git ~/Developer/better-t3
~/Developer/better-t3/scripts/custom-frontend/setup.sh
```

Keep the clone outside `~/Documents`, `~/Desktop` and `~/Downloads`, or macOS will ask you to let the background updater in.

Then choose **View → Use Custom Frontend…** in T3 Code, pick the folder the script prints, and choose **Trust and Use**. The [install guide](./docs/custom-frontend/agent-install.md) lists what the script needs and how to fix common problems.

| To                           | Do this                                |
| ---------------------------- | -------------------------------------- |
| Switch between the two looks | Press **⇧⌘F**                          |
| Go back to the standard one  | **View → Restore Bundled Frontend**    |
| Remove Better T3             | `scripts/custom-frontend/uninstall.sh` |

When T3 Code updates, Better T3 merges the new version and rebuilds itself. If that fails, the last working build stays in place.

To get new features from this repo in between:

```bash
git -C ~/Developer/better-t3 pull --no-rebase origin my-frontend
"$HOME/Library/Application Support/T3 Code Custom Frontend/update.sh" --force
```

## Contributing

If something looks wrong, press **⇧⌘F** first. If the standard interface has the same problem, read T3 Code's [CONTRIBUTING.md](./CONTRIBUTING.md) and report it [there](https://github.com/pingdotgg/t3code). If only this one has it, [open an issue here](https://github.com/paolo-auletta/better-t3/issues/new/choose), not there.

The [development runbook](./docs/operations/00_development.md#first-checkout) explains how to build from source.

## Credits

- [Better T3](https://github.com/paolo-auletta/better-t3) by [Paolo Auletta](https://github.com/paolo-auletta), the custom frontend this fork is built on (MIT).
- [T3 Code](https://github.com/pingdotgg/t3code), the app this is a fork of.
- [refurnish](https://github.com/maria-rcks/refurnish) by Maria, where the status pill and most of the line icons come from (MIT).
- [Pierre's icons](https://github.com/pierrecomputer/icons), the solid ones (Apache 2.0).

## License and trademarks

The source code is licensed under the [MIT License](./LICENSE).

T3 Code, T3 Connect, T3 Tools, and their logos belong to T3 Tools, Inc. The screenshots show them only because this interface runs inside the T3 Code app, and the projects and chats in them are made up. The license covers the code, not those names and logos. See [TRADEMARK.md](./TRADEMARK.md) before you publish a fork of your own.
