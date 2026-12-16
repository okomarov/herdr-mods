import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Textarea, TextareaState } from "gpui-base";
import { checking, closeOverlay, exec, focused, layout, notify, openOverlay, panes, props, run, setShared, settings, shared, spaces, terminals, terminalRows, theme } from "herdr";
import { afterEnter, atPromptStart, locate, message, quoteOf } from "./text.js";
import { jump, readSome } from "./jump.js";
import { findNode, savedOpen, saveOpen } from "./panels.js";

const KEY = "comments";
const PANEL = "comments-panel";
const TOGGLE = "comments-toggle";
const OTHER_PANEL = "panel";
const TAB_HEIGHT = 35;
const EDGE = 12;

function mix(background, foreground, weight) {
  return "#" + [1, 3, 5].map(i => {
    const base = parseInt(background.slice(i, i + 2), 16);
    const ink = parseInt(foreground.slice(i, i + 2), 16);
    return Math.round(base + (ink - base) * weight).toString(16).padStart(2, "0");
  }).join("");
}

function luminance(hex) {
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function quoteInk(t) {
  const bg = t.background.slice(0, 7), fg = t.foreground.slice(0, 7), muted = t.muted.slice(0, 7);
  if (contrast(muted, bg) >= 4.5) return muted;
  for (let w = 0.6; w <= 1; w += 0.1) {
    const c = mix(bg, fg, w);
    if (contrast(c, bg) >= 4.5) return c;
  }
  return luminance(bg) > 0.4 ? "#000000" : "#ffffff";
}

function everything() {
  const all = shared(KEY);
  return all && typeof all === "object" && !Array.isArray(all) ? all : {};
}

function listFor(terminal) {
  return terminal ? everything()[terminal] ?? [] : [];
}

function write(next) {
  const live = new Set(terminals().map(t => t.address));
  const out = {};
  for (const [terminal, list] of Object.entries(next)) {
    if (!list.length) continue;
    if (!live.size || terminal.includes("/") || live.has(terminal)) out[terminal] = list;
  }
  setShared(KEY, out);
}

function put(terminal, list) {
  write({ ...everything(), [terminal]: list });
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function tabTerminals() {
  const f = focused();
  if (f?.terminal) return [f.terminal];
  const tab = f?.tab;
  return tab ? panes().filter(p => p.tab === tab && p.terminal).map(p => p.terminal) : [];
}

function selected() {
  const f = focused();
  if (f?.terminal) return f.selection ? { terminal: f.terminal, sel: f.selection } : null;
  const here = tabTerminals();
  const t = terminals().find(t => t.selection && here.includes(t.address));
  return t ? { terminal: t.address, sel: t.selection } : null;
}

function readSelection() {
  const { sel, terminal } = selected() ?? {};
  if (!sel || !terminal) return null;
  const top = Math.min(sel.start.row, sel.end.row), bottom = Math.max(sel.start.row, sel.end.row);
  const from = Math.max(0, top - 3);
  const rows = [];
  for (let at = from; at <= bottom; at += 128) {
    const part = terminalRows(terminal, at, Math.min(128, bottom - at + 1));
    if (!part) return null;
    rows.push(...part.rows);
  }
  const shift = cell => ({ row: cell.row - from, col: cell.col });
  const { quote, before } = quoteOf(rows, undefined, { start: shift(sel.start), end: shift(sel.end) });
  return quote ? { terminal, quote, before } : null;
}

function readCopied(cx) {
  const copied = cx.read_from_clipboard();
  if (!copied) return null;
  for (const terminal of tabTerminals()) {
    const pane = panes().find(p => p.terminal === terminal);
    if (!pane || pane.scroll) continue;
    const rows = readSome(terminal);
    const hit = rows && locate(rows, { quote: copied });
    if (!hit) continue;
    const { quote, before } = quoteOf(rows, undefined, { start: hit.at, end: hit.to });
    run("terminal.select", { terminal, at: hit.at, to: hit.to });
    return { terminal, quote, before, marked: true };
  }
  return null;
}

function shownTerminal(previous) {
  const live = terminals().map(t => t.address);
  const f = focused();
  if (f?.terminal) return f.terminal;
  if (previous && live.includes(previous)) return previous;
  return panes().find(p => p.tab === f?.tab && p.terminal)?.terminal ?? null;
}

function programName(terminal) {
  return panes().find(p => p.terminal === terminal)?.program?.name
    ?? terminals().find(t => t.address === terminal)?.program?.name
    ?? "terminal";
}

function reason(r) {
  const raw = (r.stderr || r.stdout || "").trim();
  try {
    const e = JSON.parse(raw).error;
    if (e?.message) return e.hint ? `${e.message} (${e.hint})` : e.message;
  } catch {}
  return raw.split("\n")[0] || `hc exited with ${r.code}`;
}

function selectionKey() {
  const { terminal, sel: s } = selected() ?? {};
  return s ? `${terminal}|${s.start.row}:${s.start.col}|${s.end.row}:${s.end.col}` : "";
}

const stop = (_e, cx) => cx.stop_propagation();

export default class Comments extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.mode = p.overlay ? "box" : p.role === "toggle" ? "toggle" : "panel";
    if (this.mode === "box") return this.initBox(cx);
    if (this.mode === "panel") {
      this.term = null;
      this.edit = null;
      this.active = null;
      this.undo = null;
      this.error = null;
      this.sending = false;
      this.jobs = 0;
    }
  }

  dragged(e) {
    if (e.pressed_button !== "left") {
      this.selectionBase = selectionKey();
      this.dragFrom = undefined;
      this.dragShift = false;
      return;
    }
    if (this.dragFrom === undefined) this.dragFrom = this.selectionBase ?? "";
    if (e.modifiers.shift) this.dragShift = true;
  }

  released(e) {
    const key = selectionKey(), from = this.dragFrom, shift = this.dragShift;
    this.dragFrom = undefined;
    this.dragShift = false;
    this.selectionBase = key;
    if (!shift || from === undefined || !key || key === from) return;
    openOverlay({ mod: "comments", kind: "popup", width: 380, at: { x: e.position.x, y: e.position.y + 14 } });
  }

  showPanel(want, cx) {
    const pending = { want };
    this.pending = pending;
    cx.timer.after(1000, cx => {
      if (this.pending !== pending) return;
      this.pending = null;
      cx.notify();
    });
    run(want ? "layout.show" : "layout.hide", { id: PANEL });
  }

  syncPanels(mine, other, cx) {
    const space = spaces().find(s => s.active)?.id;
    if (!mine || !space || checking()) return;
    const open = !mine.hidden;
    if (space !== this.space) {
      const switching = this.space !== undefined;
      this.space = space;
      this.pending = null;
      const want = savedOpen(space);
      if (switching && want !== open) return this.showPanel(want, cx);
    }
    if (this.pending && this.pending.want !== open) return;
    this.pending = null;
    if (open && other && !other.hidden) {
      if (this.wasOpen) {
        this.wasOpen = false;
        return this.showPanel(false, cx);
      }
      run("layout.hide", { id: OTHER_PANEL });
    }
    this.wasOpen = open;
    saveOpen(space, open);
  }

  fitToggle(width) {
    const px = Math.ceil(width / settings().zoom) + EDGE;
    const node = findNode(layout(), TOGGLE);
    if (node && node.size?.px !== px && !checking()) run("layout.resize", { id: TOGGLE, px });
  }

  renderToggle(cx) {
    const t = theme(), root = layout();
    const mine = findNode(root, PANEL);
    this.syncPanels(mine, findNode(root, OTHER_PANEL), cx);
    const on = Boolean(mine && !mine.hidden);
    const count = listFor(this.resolve()).length;
    const label = count === 0 ? "Comments" : count === 1 ? "1 comment" : `${count} comments`;
    return h_flex().id("comments-toggle").size_full().min_w(0).items_end()
      .on_window_mouse_move(e => this.dragged(e))
      .on_window_mouse_up("left", e => this.released(e))
      .child(h_flex().h(TAB_HEIGHT).flex_none().items_center()
        .on_size_change(({ width }) => this.fitToggle(width))
        .child(h_flex().id("panel-comments").h(28).px(9).gap(6).flex_none().items_center().rounded(7)
          .accessibility_label(label).text_size(12.5).when(on, el => el.bg(t.selected)).text_color(on ? t.foreground : t.muted)
          .hover(s => s.bg(t.hover)).cursor_pointer().on_mouse_down("left", stop)
          .on_click((_e, cx) => this.showPanel(!on, cx))
          .child(svg("mods/comments/comments.svg").size(14)).child(label)));
  }

  async close() {
    if (this.target?.marked) run("terminal.clear_selection", { terminal: this.target.terminal });
    this.input?.release();
    this.input = null;
    this.edit?.state.release();
    this.edit = null;
  }

  track() {
    const s = this.input ?? this.edit?.state;
    if (!s) return;
    const range = s.selected_range();
    const next = { value: s.value(), start: range.start, end: range.end };
    if (this.now && this.now.value !== next.value) this.before = this.now;
    this.now = next;
  }

  entered(state) {
    const range = state.selected_range();
    return afterEnter(state.value(), range.start, [this.now, this.before]);
  }

  wire(state, onEnter, onBlur) {
    this.now = null;
    this.before = null;
    state.on("change", (_e, cx) => { this.track(); cx.notify(); });
    this.submit = e => {
      if (e?.shift || e?.secondary) return;
      onEnter(this.entered(state));
    };
    state.on("submit", this.submit);
    state.on("focus", (_e, cx) => { this.focus = true; cx.notify(); });
    state.on("blur", (_e, cx) => { this.focus = false; onBlur?.(); cx.notify(); });
  }

  initBox(cx) {
    const read = readSelection() ?? readCopied(cx);
    if (!read) {
      this.dead = true;
      closeOverlay(props().overlay);
      notify({ title: "Select some text first", body: "If you already have, hold Shift while you drag.", level: "info" });
      return;
    }
    this.target = read;
    this.saved = false;
    this.focus = true;
    this.input = TextareaState.new({ placeholder: "Add a comment", rows: 2 });
    this.input.set_auto_grow(2, 6);
    this.wire(this.input, value => this.saveBox(value));
    this.input.focus();
  }

  saveBox(value) {
    const text = value.trim();
    if (this.saved || !text) return;
    this.saved = true;
    const { terminal, quote, before } = this.target;
    put(terminal, [...listFor(terminal), { id: newId(), quote, before, text }]);
    closeOverlay(props().overlay);
  }

  renderBox() {
    const t = theme();
    if (this.dead) return div();
    const key = (e, cx) => {
      if (e.key === "escape") { closeOverlay(props().overlay); cx.stop_propagation(); }
    };
    return v_flex().id("comment-box").w_full().min_h(0).p(10).gap(8).bg(t.popover).text_color(t.foreground)
      .on_key_down(key).on_key_up(() => this.track()).on_mouse_up("left", () => this.track())
      .child(Textarea.new(this.input).w_full().px(10).py(7).rounded(9).border_1()
        .border_color(this.focus ? t.accent : t.input).bg(t.background).text_size(12.8).text_color(t.foreground))
      .child(h_flex().items_center().gap(8)
        .child(div().flex_1().text_size(11.5).text_color(t.muted).child("Enter saves, Esc cancels"))
        .child(h_flex().id("comment-save").h(30).px(14).items_center().rounded(8).bg(t.solid).text_color(t.solid_foreground)
          .text_size(12.5).font_medium().cursor_pointer().hover(s => s.opacity(0.88))
          .on_click(() => this.saveBox(this.input.value())).child("Save")));
  }

  resolve() {
    this.term = shownTerminal(this.term);
    return this.term;
  }

  startEdit(comment, cx) {
    this.finishEdit(true);
    const state = TextareaState.new({ value: comment.text, rows: 2 });
    state.set_auto_grow(2, 8);
    const edit = { id: comment.id, terminal: this.term, comment, state };
    this.edit = edit;
    this.wire(state, value => this.finishEdit(true, value), () => this.finishEdit(true));
    state.focus();
    state.set_selected_range({ start: comment.text.length, end: comment.text.length });
    cx.notify();
  }

  finishEdit(keep, entered) {
    const edit = this.edit;
    if (!edit) return;
    this.edit = null;
    const text = (entered ?? edit.state.value()).trim();
    edit.state.release();
    this.now = null;
    this.before = null;
    if (!keep || !text || text === edit.comment.text) return;
    const list = listFor(edit.terminal);
    if (!list.some(c => c.id === edit.id)) return;
    put(edit.terminal, list.map(c => (c.id === edit.id ? { ...c, text } : c)));
  }

  cancelEdit(cx) {
    this.finishEdit(false);
    cx.notify();
  }

  go(comment, cx) {
    const terminal = this.term;
    if (!terminal) return;
    const id = ++this.jobs;
    return cx.spawn(async cx => {
      const ok = await jump(cx, terminal, comment, () => this.jobs === id);
      if (ok === false) notify({ title: "Can't find that text any more", body: "It may have been cleared from this session.", level: "info" });
    });
  }

  clicked(comment, edit, cx) {
    this.active = comment.id;
    this.undo = null;
    this.error = null;
    if (edit) this.startEdit(comment, cx);
    else this.finishEdit(true);
    this.go(comment, cx);
    cx.notify();
  }

  remove(comment, cx) {
    const list = listFor(this.term);
    const index = list.findIndex(c => c.id === comment.id);
    if (index < 0) return;
    if (this.edit?.id === comment.id) this.finishEdit(false);
    this.error = null;
    this.undo = { terminal: this.term, comment, index };
    put(this.term, list.filter(c => c.id !== comment.id));
    cx.notify();
  }

  restore(cx) {
    const u = this.undo;
    this.undo = null;
    if (!u) return;
    const list = listFor(u.terminal).slice();
    list.splice(Math.min(u.index, list.length), 0, u.comment);
    put(u.terminal, list);
    cx.notify();
  }

  async freePrompt(cx, terminal) {
    const pane = panes().find(p => p.terminal === terminal);
    if (pane?.app !== "claude-code" || pane.status === "blocked") return false;
    run("terminal.select", { terminal, at: "cursor" });
    await cx.sleep(10);
    const at = terminals().find(t => t.address === terminal)?.selection?.start;
    run("terminal.clear_selection", { terminal });
    const row = at && terminalRows(terminal, at.row, 1)?.rows[0];
    if (!row || !atPromptStart(row, at.col)) return false;
    run("terminal.send_key", { terminal, keys: "ctrl-u" });
    return true;
  }

  send(cx) {
    const terminal = this.term;
    this.finishEdit(true);
    const sent = listFor(terminal);
    if (!terminal || !sent.length || this.sending) return;
    this.jobs++;
    this.active = null;
    this.undo = null;
    this.error = null;
    this.sending = true;
    this.waiting = false;
    const rest = () => listFor(terminal).filter(c => !sent.some(s => s.id === c.id));
    cx.notify();
    cx.spawn(async cx => {
      let failure = null;
      const quick = await this.freePrompt(cx, terminal);
      if (quick) put(terminal, rest());
      else cx.timer.after(4000, cx => { this.waiting = this.sending; cx.notify(); });
      try {
        const r = await exec("hc", ["send", terminal, message(sent)], { timeout: 120000 });
        if (r.code !== 0) failure = reason(r);
        if (failure?.includes(" is blocked")) failure = `${programName(terminal)} is waiting for your answer. Reply to it first, then send again.`;
      } catch (e) {
        failure = String(e?.message ?? e);
      }
      this.sending = false;
      this.waiting = false;
      if (failure) this.error = failure;
      put(terminal, failure ? [...sent, ...rest()] : rest());
      cx.notify();
    });
  }

  renderCard(t, comment, mono, size, ink, cx) {
    const editing = this.edit?.id === comment.id;
    const marked = editing || this.active === comment.id;
    const lines = comment.quote.split("\n");
    const key = (e, cx) => {
      if (e.key === "escape") { this.cancelEdit(cx); cx.stop_propagation(); }
    };
    return div().id(`card-${comment.id}`).relative().rounded(9).px(10).py(9).flex_none()
      .when(marked, el => el.bg(t.selected)).when(!marked, el => el.hover(s => s.bg(t.hover)))
      .child(v_flex().id(`quote-${comment.id}`).gap(1).pr(26).font_family(mono).text_size(size).text_color(ink).cursor_pointer()
        .on_click((_e, cx) => this.clicked(comment, false, cx))
        .children(lines.map((l, i) => div().child(`> ${l}`))))
      .child(editing
        ? div().id(`edit-${comment.id}`).mt(6).on_key_down(key).on_key_up(() => this.track()).on_mouse_up("left", () => this.track())
          .child(Textarea.new(this.edit.state).w_full().px(8).py(4).rounded(6).border_1()
            .border_color(this.focus ? t.accent : t.input).bg(t.background).font_family(mono).font_medium().text_size(size).text_color(t.foreground))
        : v_flex().id(`text-${comment.id}`).mt(6).font_family(mono).font_medium().text_size(size).text_color(t.foreground).cursor_pointer()
          .on_click((_e, cx) => this.clicked(comment, true, cx))
          .children(comment.text.split("\n").map(l => div().min_h(size * 1.4).child(l))))
      .child(div().id(`remove-${comment.id}`).absolute().top(8).right(8).size(20).flex().items_center().justify_center().rounded_full()
        .bg(t.raised).text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground)).cursor_pointer()
        .accessibility_label("Delete comment").tooltip("Delete comment")
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.remove(comment, cx); })
        .child(svg("mods/pane/close.svg").size(10)));
  }

  renderPanel(cx) {
    const t = theme();
    const s = settings();
    const mono = s.font_family, size = Math.round((s.font_size ?? 14) * 0.88 * 10) / 10;
    const terminal = this.resolve();
    const list = listFor(terminal);
    const ink = quoteInk(t);
    const name = programName(terminal);
    const empty = !list.length;
    return v_flex().id("comments").size_full().min_h(0).bg(t.background).text_color(t.foreground)
      .child(v_flex().id("comment-list").flex_1().min_h(0).overflow_y_scrollbar().mode("hover").p(8).gap(4)
        .when(empty && !this.undo, el => el.child(div().p(12).text_size(12.5).text_color(t.muted).child("No comments yet. Hold Shift and drag over terminal text to add one.")))
        .children(list.map(c => this.renderCard(t, c, mono, size, ink, cx)))
        .when(Boolean(this.undo), el => el.child(h_flex().id("comment-undo").gap(10).px(10).py(8).text_size(12.5).text_color(t.muted)
          .child(div().child("Comment deleted"))
          .child(div().id("comment-undo-button").font_medium().text_color(t.foreground).cursor_pointer().hover(s => s.underline())
            .on_click((_e, cx) => this.restore(cx)).child("Undo")))))
      .when(Boolean(this.waiting), el => el.child(div().id("comment-waiting").px(14).pb(8).text_size(12).text_color(t.muted).child("Waiting for the text you left in the prompt. Send or clear it to go now.")))
      .when(Boolean(this.error), el => el.child(div().id("comment-error").px(14).pb(8).text_size(12).text_color(t.blocked).child(`Could not send: ${this.error}`)))
      .when(!empty, el => el.child(h_flex().id("comment-foot").h(56).flex_none().px(10).items_center().justify_end().border_t_1().border_color(t.border)
        .child(h_flex().id("comment-send").h(32).px(14).items_center().rounded(8).bg(t.solid).text_color(t.solid_foreground)
          .text_size(12.5).font_medium().cursor_pointer().hover(s => s.opacity(0.88)).when(this.sending, el => el.opacity(0.6))
          .on_click((_e, cx) => this.send(cx)).child(this.sending ? "Sending..." : `Send to ${name}`))));
  }

  render(cx) {
    if (this.mode === "box") return this.renderBox();
    if (this.mode === "toggle") return this.renderToggle(cx);
    return this.renderPanel(cx);
  }
}
