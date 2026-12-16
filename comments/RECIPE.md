# Comments

Read first. Comment inline. Send once. Leave comments right where they belong as you read your agent's answer. Hold Shift and drag over any text to comment on it, click a comment to jump back to its text, and send them all in one message when you're ready.

![Comments](preview.png)

## What you see

- **Comments button**, beside the tab bar: 28px high, 14px speech-bubble icon, 12.5px label, 7px corners, matching Files and Changes. It reads "Comments", "1 comment" or "N comments" for the focused terminal, and has the `selected` background while the panel is open.
- **Comment box**, a 380px window with no handle and no close button: a text area (2 to 6 lines, placeholder "Add a comment"), the hint "Enter saves, ⌘Enter sends" ("Ctrl+Enter" off macOS) and two buttons, Send now (outlined) and Save (dark, rightmost). It doesn't repeat the selected text.
- **Comments panel**, 368px, resizable from 280 to 900px. Each comment is a card: the quote in muted text with `> ` before each line, then the comment in medium weight, both in the terminal font at 0.88 of its size. A round 20px × sits at the top right. The selected card has the `selected` background.
- Under the list, a field for typing a comment (2 to 6 lines, placeholder "Add a comment") with the hint "Enter adds it to the list". It is always shown.
- Below it, a 56px row with "Send all to Claude Code" (the terminal's program name). The button is always there. While the list is empty it is inactive, its fill and label mixed 40% into the panel background, so nothing moves when the first comment arrives.
- Empty list: "No comments yet. Hold Shift and drag over terminal text, or type one below."
- Herdr theme tokens throughout: quotes and hints in `muted`, buttons in `solid` (Save, Send all) or outlined in `border` (Send now), 30px high. Buttons, text fields and cards have 8px corners.

## How it behaves

- Releasing a drag opens the box only if Shift was held and the drag made a new selection. `mod.open:comments` (⇧⌘M) opens it for an existing selection. If Herdr has none and a full-screen program is showing, it looks for the clipboard's text on screen, highlights it and comments on that. The highlight stays after the box closes. If the text appears more than once, it takes the last one. With nothing found it shows "Select some text first". When a pane without a terminal has the focus, such as the file editor a clicked link opens, both look in the terminals of the same tab.
- The box opens just below the last drag, or above it if it would run past the bottom of the window. It is a draggable window: drag any empty part of it and it stays where dropped. A click outside it closes it and goes no further, so the terminal keeps its selection. The box takes the keyboard when it opens, and again a moment later, since Herdr hands the keyboard back to the terminal when the ⇧⌘M launcher closes.
- In the box, Enter saves, Shift+Enter adds a line and Esc cancels. Saving doesn't open the panel.
- ⌘Enter or Send now delivers that one comment at once, without adding it to the list, and leaves the saved ones. If the agent's prompt holds text, a notice after 4 seconds says it is waiting. If delivery fails, the comment goes into the list and a notice says why.
- A comment typed in the panel has no quote. It can't be jumped to, clicking it only edits it, and it is sent as plain text without a `> ` line.
- Comments belong to a terminal. The panel and the count follow the focused one. Comments of terminals that have ended are dropped.
- Clicking a quote scrolls to the passage and highlights it. Clicking a comment does that and edits it in place: Enter or leaving the field saves, Esc restores. If the text is gone, a notice says so.
- × deletes. "Comment deleted  Undo" stays until the next action.
- Send joins the comments, each as its quoted passage and then the comment, with a blank line between, and delivers one message. The list empties at once. A failed send puts the comments back and shows the reason above the button.
- With unsent text in the agent's prompt, Herdr holds the message. The comments stay in the list and after 4 seconds the panel says what it is waiting for.
- If the agent is waiting on a question, nothing is sent: "Claude Code is waiting for your answer. Reply to it first, then send again."
- Opening Comments closes Files or Changes, and the other way round. Each space remembers whether Comments was open.
- Agent status changes nothing else in how the mod looks.

## Built from

A mod share folder: `mods/comments/`, `keys.json`, this recipe and `preview.png`. No layout file.

### Add to your layout

1. Tell the person the mod runs `hc send`, reads the text of the terminal they comment on, reads the clipboard when ⇧⌘M is pressed in a full-screen program with no Herdr selection, and makes no network requests.
2. Copy `mods/comments/` to `mods/comments/` in Herdr's home. If another mod has that name, rename this one, along with `mod: "comments"`, `mods/comments/` in `main.js` and the action in `keys.json`.
3. Look at the layout in use. If it is one of Herdr's own, clone it with `layout.clone` and edit the clone. Otherwise edit it in place. Leave every other node and property alone.
4. Find the tab bar, the block whose mod is `sheet-tabs` or `tabs`. Put it in a row with this block after it. The row takes over the tab bar's `size` and gets `"resizable": false`. The tab bar keeps its other properties.

   ```json
   { "id": "comments-toggle", "type": "block", "content": { "mod": "comments", "props": { "role": "toggle" } }, "size": { "px": 113 }, "window_drag": true }
   ```

   On Linux and Windows the tab bar draws the window buttons at its right end, so put this block before it instead.
5. Add this column right after the node with the id `panel`, which holds Files and Changes:

   ```json
   { "id": "comments-panel", "type": "column", "size": { "px": 368 }, "min": 280, "max": 900, "hidden": true, "padding": [1, 0], "children": [{ "id": "comments", "type": "block", "content": { "mod": "comments" } }] }
   ```

6. Merge `keys.json` into the person's keys. On Linux and Windows use `ctrl-shift-m`. Ask before replacing a key they already use.
7. Run `herdr-app check` on the mod, then `herdr-app status` and confirm that `errors` is empty.

To remove it, take out those two nodes, the key and `mods/comments/`.

### Modules

- `main.js`: one view with three roles. `props().overlay` set with `props().box` is the box, `props().overlay` alone is the launcher that `mod.open:comments` opens, which reads the selection and asks the button to open the box, `role: "toggle"` is the button, otherwise it is the panel. The button is always on screen, so it also watches `on_window_mouse_move` and `on_window_mouse_up` for the drag, resizes its own block to fit the label, and keeps the two panels from being open together.
- `text.js`: pure functions that turn selected cells into a quote (joining wrapped lines), find a quote on screen again, and build the message.
- `jump.js`: finds a passage in the scrollback, or pages up through Claude Code's full-screen view until it appears, then selects it.
- `panels.js`: finds layout nodes and stores which spaces had the panel open.
- `herdr` functions: `focused`, `terminals`, `terminalRows`, `panes`, `spaces`, `layout`, `shared`, `setShared`, `settings`, `theme`, `props`, `openOverlay`, `closeOverlay`, `notify`, `exec`, `run`, `checking`, `window`. `kind: "window"` overlays and `on_mouse_down_out` for the box. `cx.read_from_clipboard()` from `gpui-kit`, and the global `window.viewport_size()` to place the box. The button opens every box, so it can place it from the last drag it saw: the launcher hands its selection over in the shared key `comments-open`, and Send now hands its comment over in `comments-outbox`. Each copy of a mod with different props gets its own `localStorage`, so it can't carry anything between the roles. Commands: `terminal.select`, `terminal.clear_selection`, `terminal.send_key`, `layout.show`, `layout.hide`, `layout.resize`.
- Program: `hc send`, with a 120-second limit.
- Art: `comments.svg`, plus Herdr's own `mods/pane/close.svg`.

## Watch out

- Claude Code's full-screen mode takes plain drags for itself. Only Shift+drag makes a Herdr selection there. A plain drag is copied to the clipboard without Claude Code's margin markers (`⏺`, `●`, `✻`), so `locate` ignores them.
- Keep the panel out of the `panel-body` stack. Herdr's tab bar only knows Files and Changes, and closes anything else there when the space changes.
- The button block must stay visible. Without it, Shift+drag opens nothing.
- `hc send` waits for three seconds without input from the person, and up to a minute if it thinks a prompt is half typed. When Claude Code's cursor is at the start of an empty prompt, the mod presses Ctrl+U first, which ends that wait. It never does this with text in the prompt.
- Use `exec("hc", ...)`, not `hc()`: the latter stops after 30 seconds, sooner than a held message can arrive.
- Jumping stops after 10 seconds of paging.
- The button and `comments-panel` ids are fixed in `main.js`.

## Done when

- `herdr-app check` passes and `herdr-app status` shows no errors.
- The layout has the same sidebar, tabs and panels as before, plus the button and the hidden panel.
- Shift+drag opens the box on release. A plain drag doesn't.
- In Claude Code, a plain drag and then ⇧⌘M opens the box with the same text highlighted.
- With the file editor open and focused beside Claude Code, ⇧⌘M still opens the box for text selected or dragged over in Claude Code.
- Saving a comment changes the button to "1 comment".
- Clicking a quote that has scrolled away in a Claude Code session brings it back, highlighted.
- The box opens below the selection, and above it when the selection is near the bottom of the window.
- Dragging the box moves it, and a click outside it closes it.
- ⌘Enter in the box sends that one comment to the agent and leaves the saved ones in the list.
- A comment typed in the panel appears in the list without a quote, and Send all delivers it as plain text.
- Sending two comments gives the agent one message with both, and the list empties.
- Opening Files closes Comments, and opening Comments closes Files.
