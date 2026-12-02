// Parses a full-context diff into the base's lines and, for this side, what
// replaces each base line (`rep`) and what is inserted before it (`ins`).
export function parseDiff(text) {
  const base = [];
  const rep = new Map();
  const ins = new Map();
  if (/^Binary files /m.test(text)) return { base, rep, ins, binary: true };
  let removed = [];
  let added = [];
  const flush = () => {
    removed.forEach((i, k) => rep.set(i, k < added.length ? { text: added[k], kind: "change" } : { text: "", kind: "del" }));
    const extra = added.slice(removed.length).map((t) => ({ text: t, kind: "add" }));
    if (extra.length) ins.set(base.length, [...(ins.get(base.length) ?? []), ...extra]);
    removed = [];
    added = [];
  };
  let inHunk = false;
  for (const l of text.split("\n")) {
    if (l.startsWith("@@")) inHunk = true;
    else if (!inHunk || l.startsWith("\\")) continue;
    else if (l.startsWith("+")) added.push(l.slice(1));
    else if (l.startsWith("-")) {
      removed.push(base.length);
      base.push(l.slice(1));
    } else if (l.startsWith(" ")) {
      flush();
      base.push(l.slice(1));
    }
  }
  flush();
  return { base, rep, ins };
}

// Rows of { base, a, b } cells ({ text, kind } or null), the base's lines as the spine.
export function align(da, db) {
  const base = da.base.length ? da.base : db.base;
  const cell = (d, i) => d.rep.get(i) ?? { text: base[i], kind: "same" };
  const rows = [];
  for (let i = 0; i <= base.length; i++) {
    const ia = da.ins.get(i) ?? [];
    const ib = db.ins.get(i) ?? [];
    for (let r = 0; r < Math.max(ia.length, ib.length); r++) rows.push({ base: null, a: ia[r] ?? null, b: ib[r] ?? null });
    if (i < base.length) rows.push({ base: { text: base[i], kind: "same" }, a: cell(da, i), b: cell(db, i) });
  }
  return rows;
}
