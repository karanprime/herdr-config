// Turns path-like text in markdown into links with a herdr-file: scheme.

const FILE = String.raw`(?:~|\.{1,2})?/?[\w.@+-]+(?:/[\w.@+-]+)+\.[A-Za-z][A-Za-z0-9]*(?::\d+(?::\d+)?)?`;
const ABS = String.raw`(?:~|\.{1,2})?(?:/[\w.@+-]*\w){2,}/?`;
const DOTREL = String.raw`\.[\w-]+(?:/[\w.@+-]*\w)+`;
const PATH = `(?:${FILE}(?![\\w/@+-])|${ABS}|${DOTREL})`;
const BARE = new RegExp(String.raw`(?<![\w/:.@+~-])(?<!\]\()${PATH}`, "g");
const WHOLE = new RegExp(`^${PATH}$`);

const href = (p) => `herdr-file:?p=${encodeURIComponent(p)}`;

export const linkify = (md) => {
  let fenced = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        fenced = !fenced;
        return line;
      }
      if (fenced) return line;
      return line
        .split(/(`[^`]*`)/)
        .map((part, i) => {
          if (i % 2) {
            const inner = part.slice(1, -1);
            return WHOLE.test(inner) ? `[${part}](${href(inner)})` : part;
          }
          return part.replace(BARE, (p) => `[${p}](${href(p)})`);
        })
        .join("");
    })
    .join("\n");
};

export const fromHref = (url) => {
  const m = url.match(/^herdr-file:\/*\??(?:.*&)?p=([^&#]*)/);
  return m ? decodeURIComponent(m[1]) : null;
};
