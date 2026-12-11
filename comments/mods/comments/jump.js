import { terminalRows, panes, run } from "herdr";
import { locate } from "./text.js";

const CHUNK = 128;
const CAP_MS = 10000;
const SETTLE_MS = 40;
const CHANGE_MS = 200;
const STEP_MS = 10;

export function readSome(terminal) {
  const first = terminalRows(terminal, 0, CHUNK);
  if (!first) return null;
  const rows = first.rows.slice();
  for (let at = CHUNK; at < first.total; at += CHUNK) {
    const next = terminalRows(terminal, at, CHUNK);
    if (!next) return null;
    rows.push(...next.rows);
  }
  return rows;
}

async function readHistory(cx, terminal, current) {
  const first = terminalRows(terminal, 0, CHUNK);
  if (!first) return null;
  const rows = first.rows.slice();
  for (let at = CHUNK, n = 0; at < first.total; at += CHUNK, n++) {
    if (n % 16 === 15) {
      await cx.sleep(1);
      if (!current()) return null;
    }
    const next = terminalRows(terminal, at, CHUNK);
    if (!next) return null;
    rows.push(...next.rows);
  }
  return rows;
}

const signature = rows => rows.slice(1, Math.ceil(rows.length / 2)).map(row => row.cells.map(c => c.text).join("")).join("\n");

export async function jump(cx, terminal, comment, current) {
  const pane = () => panes().find(p => p.terminal === terminal);
  const key = keys => run("terminal.send_key", { terminal, keys });
  const select = hit => run("terminal.select", { terminal, at: hit.at, to: hit.to });
  const history = Boolean(pane()?.scroll);
  const rows = history ? await readHistory(cx, terminal, current) : readSome(terminal);
  if (!rows) return false;
  if (!current()) return null;
  let hit = locate(rows, comment);
  if (hit) {
    select(hit);
    return true;
  }
  if (history || pane()?.app !== "claude-code") return false;

  const changed = async before => {
    for (let waited = 0; waited < CHANGE_MS; waited += STEP_MS) {
      await cx.sleep(STEP_MS);
      const now = readSome(terminal);
      if (!now || signature(now) !== before) return true;
    }
    return false;
  };

  const start = Date.now();
  key("ctrl-end");
  await changed(signature(rows));
  for (;;) {
    if (!current()) return null;
    const view = readSome(terminal);
    if (!view) return false;
    hit = locate(view, comment);
    if (hit) {
      await cx.sleep(SETTLE_MS);
      if (!current()) return null;
      const again = readSome(terminal);
      hit = again && locate(again, comment);
      if (hit) {
        select(hit);
        return true;
      }
    }
    if (Date.now() - start > CAP_MS) break;
    key("pageup");
    if (!(await changed(signature(view)))) break;
  }
  key("ctrl-end");
  return false;
}
