# Comments for [Herdr](https://herdr.dev)

## Read first. Comment inline. Send once.

Leave comments right where they belong as you read your agent's answer. No jumping back and forth, no notes in another app, no interrupting mid-answer. Review, refine, and send all your feedback together when you're ready.

![Commenting on a long plan, deleting a comment that a later section answers, and sending the rest](demo.gif)

- **Comment in context.** Select any text and leave a comment right there.
- **Keep reading.** Your comments stay anchored to the text, so you never lose your place. Click one to jump back to its text.
- **Send when ready.** Edit or remove comments as you go, then submit them all in one message, each tied to the text it refers to.

## Install

Ask an agent inside Herdr:

> Read ~/.config/herdr-app/AGENTS.md, then add the Herdr mod at https://github.com/okomarov/herdr-mods/tree/main/comments. Follow its RECIPE.md and keep my current layout.

Or follow [the steps](RECIPE.md#add-to-your-layout) yourself.

## Use

- **Shift+drag** over text to comment on it. A plain drag still copies. ⇧⌘M comments on text you've already selected, including a plain drag in Claude Code.
- The box has **Save** (Enter) and **Send now** (⌘Enter). Send now delivers that one comment at once and leaves the ones you've saved. Drag the box by any empty part to move it out of the way.
- **Comments**, next to Files and Changes, opens your list. Click the quoted text to jump to it, or your own words to jump and edit.
- Type a comment with no quote in the field under the list and press Enter to add it. **Send all** delivers the whole list in one message.

## Good to know

- It runs `hc send` to deliver your comments and makes no network requests of its own.
- Claude Code copies what you drag over, so ⇧⌘M reads your clipboard there to find the text on screen. It does this only when you press the shortcut.
- Unsent comments are kept as plain text in Herdr's `shared.json`.
- If you use one of Herdr's own layouts, installing makes a copy of it, and that copy won't get Herdr's layout updates.
- Tested on macOS with Herdr 0.1.21 and Claude Code.

[Apache 2.0](../LICENSE)
