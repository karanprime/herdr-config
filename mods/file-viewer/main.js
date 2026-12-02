// Opened by a ctrl/cmd-click on a file path in a terminal (link.js). Reads the
// file on its machine and shows it: markdown rendered, everything else in a
// readonly editor (a directory shows a listing) with syntax colors. Paths in markdown are links that
// open the same way.

import { View, div } from "gpui-kit";
import { Editor, EditorState, TextView } from "gpui-base";
import { props, readTextFile, exec, hc, theme } from "herdr";
import { linkify, fromHref } from "./linkify.js";
import { openFile } from "./open.js";

const LANGS = {
  js: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript",
  py: "python", rs: "rust", go: "go", c: "c", h: "cpp", cc: "cpp", cpp: "cpp", hpp: "cpp",
  cs: "csharp", lua: "lua", luau: "lua", sh: "bash", css: "css", html: "html",
  json: "json", toml: "toml", yml: "yaml", yaml: "yaml", sql: "sql", cmake: "cmake",
};

export default class FileViewer extends View {
  init(_props, cx) {
    const { path, line, machine, cwd, space } = props() ?? {};
    this.place = { cwd, space, machine };
    this.state = null;
    this.text = null;
    this.error = null;
    this.entries = null;
    if (path) this.load(path, line, cx);
  }

  async load(path, line, cx) {
    const { machine } = this.place;
    this.line = line;
    this.path = path.length > 1 ? path.replace(/\/+$/, "") : path;
    try {
      const dir = path.endsWith("/") || (await exec("test", ["-d", this.path], { on: machine })).code === 0;
      if (dir) {
        const r = await exec("ls", ["-1Ap", this.path], { on: machine });
        if (r.code !== 0) throw new Error(r.stderr.trim() || `Can't list ${path}`);
        const names = r.stdout.split("\n").filter(Boolean);
        const dirs = names.filter((n) => n.endsWith("/"));
        this.entries = [...dirs, ...names.filter((n) => !n.endsWith("/"))];
        this.state = this.text = null;
      } else {
        const text = await readTextFile(this.path, { on: machine });
        if (text == null) throw new Error(`Can't read ${path}`);
        this.entries = null;
        this.show(text, this.path, line);
      }
      this.error = null;
    } catch (e) {
      this.error = String(e?.message ?? e);
    }
    cx.notify();
  }

  show(text, path, line) {
    const ext = path.split(".").pop().toLowerCase();
    this.md = ext === "md" || ext === "markdown";
    this.text = this.md ? linkify(text) : text;
    if (this.md) return;
    this.state = EditorState.new({ language: LANGS[ext], value: text, readonly: true, line_numbers: true });
    if (line > 1) {
      const lines = text.split("\n");
      const at = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
      this.state.set_selected_range({ start: at, end: at });
    }
  }

  follow(url, cx) {
    if (/^https?:/.test(url)) return cx.open_url(url);
    const raw = fromHref(url) ?? url.replace(/^file:\/\//, "");
    const dir = this.path.replace(/\/[^/]*$/, "");
    openFile({ raw, ...this.place, cwd: this.place.cwd ?? dir });
  }

  async openInCode(cx) {
    const { machine } = this.place;
    const script = [
      'case "$1" in "~/"*) p="$HOME/${1#\\~/}";; *) p="$1";; esac',
      'd="$p"; [ -d "$p" ] || d=$(dirname "$p")',
      'r=$(cd "$d" && git rev-parse --show-toplevel 2>/dev/null || pwd)',
      'o=$(cd "$r/.." && git rev-parse --show-toplevel 2>/dev/null); [ "$o" = "$(dirname "$r")" ] && r="$o"',
      'printf "%s\\n%s" "$r" "$p"',
    ].join("\n");
    try {
      const r = await exec("sh", ["-c", script, "sh", this.path], { on: machine });
      if (r.code !== 0) throw new Error(r.stderr.trim());
      const [root, file] = r.stdout.split("\n");
      const goto = this.line ? `${file}:${this.line}` : file;
      const host = machine && (JSON.parse((await hc(["machine", "ls", "--json"])).stdout).machines.find((m) => m.name === machine)?.target ?? machine);
      const uri = (p) => `vscode-remote://ssh-remote+${host}${encodeURI(p)}`;
      const args = host ? ["--folder-uri", uri(root), "--file-uri", this.line ? `${uri(file)}:${this.line}` : uri(file)] : [root, "-g", goto];
      const c = await exec("code", args);
      if (c.code !== 0) throw new Error(c.stderr.trim());
    } catch (e) {
      this.error = String(e?.message ?? e);
      cx.notify();
    }
  }

  header(cx) {
    const t = theme();
    return div().flex().items_center().justify_between().px_3().py_1().bg(t.chrome)
      .child(div().text_color(t.muted).child(this.path ?? ""))
      .child(div().px_2().py_0p5().cursor_pointer().text_color(t.accent).hover((s) => s.bg(t.hover)).on_click((_e, c) => this.openInCode(c)).child("Open in VS Code"));
  }

  join(name) {
    return `${this.path.replace(/\/$/, "")}/${name}`;
  }

  list(cx) {
    const t = theme();
    const row = (label, onClick, color) =>
      div().px_3().py_1().cursor_pointer().text_color(color).hover((s) => s.bg(t.hover)).on_click((_e, c) => onClick(c)).child(label);
    const up = this.path === "/" ? [] : [row("../", (c) => this.load(this.path.replace(/\/[^/]*$/, "") || "/", null, c), t.muted)];
    const rows = this.entries.map((n) =>
      n.endsWith("/")
        ? row(n, (c) => this.load(this.join(n), null, c), t.accent)
        : row(n, () => openFile({ raw: this.join(n), ...this.place }), t.foreground));
    return div().size_full().overflow_y_scroll().child(div().px_3().py_2().text_color(t.muted).child(this.path)).children([...up, ...rows]);
  }

  render(cx) {
    const body = this.error
      ? div().p_4().child(this.error)
      : this.entries
        ? this.list(cx)
      : this.md
        ? div().size_full().overflow_y_scroll().p_4().child(TextView.markdown("md", this.text).on_link_click((url, cx) => this.follow(url, cx)))
        : this.state
          ? div().size_full().child(Editor.new(this.state))
          : div().p_4().child("Loading…");
    return div().size_full().flex().flex_col().child(this.header(cx)).child(div().flex_1().min_h_0().child(body));
  }
}
