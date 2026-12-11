export function findNode(node, id) {
  if (!node || node.id === id) return node ?? null;
  for (const child of node.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function saved() {
  try {
    const open = JSON.parse(localStorage.getItem("open") ?? "{}");
    if (open && typeof open === "object" && !Array.isArray(open)) return open;
  } catch {}
  return {};
}

export function savedOpen(space) {
  return saved()[space] === true;
}

export function saveOpen(space, open) {
  const all = saved();
  if ((all[space] === true) === open) return;
  if (open) all[space] = true;
  else delete all[space];
  localStorage.setItem("open", JSON.stringify(all));
}
