const SHORT = 24;
const BEFORE = 40;
const IGNORED = /[\s⏺●✻]/gu;
const LIST_START = /^(?:[-*+•●○◦▪‣▸►❯>$#%]\s|\d+[.)]\s|[A-Za-z][.)]\s|[─-╿▀-▟⏺⎿✻✽*·]|[-*+•]$)/u;

function cellsOf(row) {
  const out = [];
  let col = 0;
  for (const c of row.cells) {
    const w = c.wide ? 2 : 1;
    out.push({ text: c.text, col, end: col + w - 1 });
    col += w;
  }
  return out;
}

function widthOf(rows) {
  let max = 0;
  for (const row of rows) {
    let w = 0;
    for (const c of row.cells) w += c.wide ? 2 : 1;
    if (w > max) max = w;
  }
  return max;
}

function textOf(row, from, to) {
  let out = "";
  for (const c of cellsOf(row)) {
    if (c.end < from || c.col > to) continue;
    out += c.text === "" ? "\u0000" : c.text;
  }
  return out;
}

function settle(s, keepEnd) {
  const t = keepEnd ? s.replace(/\u0000+$/, "") : s.replace(/[\u0000\s]+$/, "");
  return t.replace(/\u0000/g, " ").replace(/ /g, " ");
}

function order(selection) {
  const { start, end } = selection;
  return start.row > end.row || (start.row === end.row && start.col > end.col) ? [end, start] : [start, end];
}

export function quoteOf(rows, cols, selection) {
  const [a, b] = order(selection);
  const total = cols ?? widthOf(rows);
  const lines = [];
  for (let r = a.row; r <= b.row; r++) {
    const row = rows[r];
    if (!row) continue;
    const from = r === a.row ? a.col : 0;
    const to = r === b.row ? b.col : Infinity;
    const wrapped = Boolean(row.wrapped) && r < b.row;
    lines.push({
      text: settle(textOf(row, from, to), wrapped),
      raw: settle(textOf(row, 0, Infinity), false),
      wrapped,
    });
  }
  let indent = Infinity;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i - 1].wrapped || !lines[i].text.trim()) continue;
    indent = Math.min(indent, lines[i].text.length - lines[i].text.trimStart().length);
  }
  if (!Number.isFinite(indent)) indent = 0;
  const kept = lines.map((line, i) => ({
    ...line,
    text: i === 0 ? line.text.trimStart() : lines[i - 1].wrapped ? line.text : line.text.slice(Math.min(indent, line.text.length - line.text.trimStart().length)),
  }));
  if (!kept.length) return { quote: "", before: "" };
  const out = [];
  let current = kept[0].text;
  for (let i = 0; i < kept.length - 1; i++) {
    const line = kept[i], next = kept[i + 1];
    if (line.wrapped) {
      current += next.text;
      continue;
    }
    const lead = next.text.trim();
    const word = lead.split(/\s+/)[0] ?? "";
    const joins = line.text.trim() !== "" && lead !== "" && !LIST_START.test(lead)
      && line.raw.length + 1 + word.length > total - 4;
    if (joins) current += " " + lead;
    else {
      out.push(current.trimEnd());
      current = next.text;
    }
  }
  out.push(current.trimEnd());
  while (out.length && out[0] === "") out.shift();
  while (out.length && out[out.length - 1] === "") out.pop();
  return { quote: out.join("\n"), before: beforeOf(rows, a) };
}

const plain = text => text.replace(IGNORED, "");

function stream(rows, until) {
  let chars = "";
  const pos = [];
  for (let r = 0; r < rows.length; r++) {
    if (until && r > until.row) break;
    for (const c of cellsOf(rows[r])) {
      if (c.text === "") continue;
      if (until && r === until.row && c.col >= until.col) break;
      for (const ch of c.text) {
        if (!plain(ch)) continue;
        chars += ch;
        for (let k = 0; k < ch.length; k++) pos.push({ row: r, col: c.col, end: c.end });
      }
    }
  }
  return { chars, pos };
}

function beforeOf(rows, at) {
  return stream(rows, at).chars.slice(-BEFORE);
}

export function locate(rows, comment) {
  const quote = plain(comment.quote), before = plain(comment.before ?? "");
  if (!quote) return null;
  const { chars, pos } = stream(rows);
  const short = quote.length < SHORT && before;
  const needle = short ? before + quote : quote;
  const idx = chars.lastIndexOf(needle);
  if (idx < 0) return null;
  const first = short ? idx + before.length : idx;
  const last = first + quote.length - 1;
  const p = pos[first], q = pos[last];
  return { at: { row: p.row, col: p.col }, to: { row: q.row, col: q.end } };
}

export function message(comments) {
  return comments
    .map(c => (c.quote ? c.quote.split("\n").map(l => `> ${l}`).join("\n") + "\n" : "") + c.text)
    .join("\n\n");
}

export function afterEnter(value, cursor, known) {
  const cut = (s, i) => s.slice(0, i) + s.slice(i + 1);
  if (cursor < 1 || value[cursor - 1] !== "\n") return value;
  for (const base of known) {
    if (!base) continue;
    const { value: v, start, end } = base;
    if (value === v.slice(0, start) + "\n" + v.slice(end) && cursor === start + 1) return v;
  }
  return cut(value, cursor - 1);
}

export function atPromptStart(row, col) {
  const lead = cellsOf(row).filter(c => c.col < col).map(c => c.text || " ").join("");
  return lead.trim() === "❯";
}
