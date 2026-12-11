# Comments for Herdr

Comment on your coding agent's output in [Herdr](https://herdr.dev), then send all your comments back in one message.

![Selecting text, adding three comments and sending them to Claude Code](demo.gif)

## Install

Ask an agent inside Herdr:

> Read ~/.config/herdr-app/AGENTS.md, then add the Herdr mod at https://github.com/okomarov/herdr-comments. Follow its RECIPE.md and keep my current layout.

Or follow [the steps](RECIPE.md#add-to-your-layout) yourself.

## Use

- **Shift+drag** over text to comment on it. A plain drag still copies. ⇧⌘M comments on text you've already selected.
- **Comments**, next to Files and Changes, opens the list. Click a quote to jump back to it, or a comment to edit it.
- **Send** delivers them all as one message.

## Good to know

- It runs `hc send` to deliver your comments and makes no network requests of its own.
- Unsent comments are kept as plain text in Herdr's `shared.json`.
- If you use one of Herdr's own layouts, installing makes a copy of it, and that copy won't get Herdr's layout updates.
- Tested on macOS with Herdr 0.1.21 and Claude Code.

[Apache 2.0](LICENSE)
