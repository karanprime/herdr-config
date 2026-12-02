// Three-way diff of two sides (worktrees or branches) against their common
// base with master, in three columns: A, base, B. Pick A, then B, from the
// focused space's repo, on its machine too (git.js). Left: the files either
// side changed. Right: the file's lines aligned on the base, a line both sides
// changed outlined. ↑/↓ pick a file, ctrl-d/ctrl-u or the wheel scroll, Esc closes.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { spaces, focused, settings, theme, props, closeOverlay } from "herdr";
import { listRefs, defaultBranch, commonBase, changedFiles, fileDiff } from "./git.js";
import { parseDiff, align } from "./diff.js";

const ROW_HEIGHT = 30;
const VISIBLE_ROWS = 12;
const LINE_HEIGHT = 18;
const CHROME = 120; // the dialog's height not given to lines: header, columns, padding

const place = () => {
  const space = spaces().find((s) => s.id === focused()?.space);
  return { machine: space?.machine ?? null, path: space?.folder || focused()?.cwd };
};

export default class TriDiff extends View {
  init(_props, cx) {
    this.place = place();
    this.stage = "a"; // a, b, then diff
    this.refs = [];
    this.found = [];
    this.picked = [];
    this.at = 0;
    this.top = 0;
    this.error = null;
    this.status = "Listing worktrees and branches…";
    this.height = 600;
    this.files = [];
    this.file = 0;
    this.rows = [];
    this.scroll = 0;
    this.input = InputState.new({ placeholder: "Pick side A, then side B (worktree or branch)…" });
    this.input.on("change", (_e, cx) => {
      this.refilter();
      cx.notify();
    });
    this.input.on("submit", (_e, cx) => this.choose(this.found[this.at], cx));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    cx.spawn(async (cx) => {
      try {
        this.refs = await listRefs(this.place);
        this.status = null;
      } catch (e) {
        this.fail(e, cx);
      }
      this.refilter();
      cx.notify();
    });
  }

  fail(e, cx) {
    this.error = e?.message ?? String(e);
    this.status = null;
    console.error("tri-diff:", e);
    cx.notify();
  }

  refilter() {
    const terms = this.input.value().toLowerCase().split(/\s+/).filter(Boolean);
    const open = this.refs.filter((r) => !this.picked.includes(r));
    this.found = open.filter((r) => terms.every((t) => `${r.kind} ${r.label}`.toLowerCase().includes(t)));
    this.at = 0;
    this.top = 0;
  }

  close() {
    closeOverlay(props().overlay);
  }

  choose(ref, cx) {
    if (!ref) return;
    this.picked.push(ref);
    if (this.picked.length === 1) {
      this.stage = "b";
      this.input.set_value("");
      this.refilter();
      return cx.notify();
    }
    this.stage = "diff";
    this.status = "Diffing…";
    cx.notify();
    cx.spawn(async (cx) => this.load(cx));
  }

  async load(cx) {
    try {
      const [a, b] = this.picked;
      this.master = await defaultBranch(this.place);
      this.base = await commonBase(this.place, this.master, a, b);
      const [fa, fb] = await Promise.all([changedFiles(this.place, a, this.base), changedFiles(this.place, b, this.base)]);
      this.both = new Set(fa.filter((f) => fb.includes(f)));
      this.files = [...new Set([...fa, ...fb])].sort();
      this.status = this.files.length ? null : "Neither side changed anything from the base";
      cx.notify();
      await this.open(0, cx);
    } catch (e) {
      this.fail(e, cx);
    }
  }

  async open(i, cx) {
    this.file = i;
    this.scroll = 0;
    const file = this.files[i];
    if (!file) return;
    try {
      const [a, b] = this.picked;
      const [da, db] = (await Promise.all([fileDiff(this.place, a, this.base, file), fileDiff(this.place, b, this.base, file)])).map(parseDiff);
      if (this.file !== i) return;
      this.binary = da.binary || db.binary;
      this.rows = this.binary ? [] : align(da, db);
    } catch (e) {
      return this.fail(e, cx);
    }
    cx.notify();
  }

  visible() {
    return Math.max(5, Math.floor((this.height - CHROME) / LINE_HEIGHT));
  }

  scrollBy(n) {
    this.scroll = Math.max(0, Math.min(Math.max(0, this.rows.length - this.visible()), this.scroll + n));
  }

  move(by, count) {
    if (count) this.at = (this.at + by + count) % count;
    if (this.at < this.top) this.top = this.at;
    if (this.at >= this.top + VISIBLE_ROWS) this.top = this.at - VISIBLE_ROWS + 1;
  }

  key(e, cx) {
    const ctrl = e.modifiers.control;
    const down = e.key === "down" || (ctrl && (e.key === "n" || e.key === "j"));
    const up = e.key === "up" || (ctrl && (e.key === "p" || e.key === "k"));
    if (e.key === "escape") return this.close();
    if (this.stage === "diff") {
      if (down && this.file < this.files.length - 1) this.open(this.file + 1, cx);
      else if (up && this.file > 0) this.open(this.file - 1, cx);
      else if (ctrl && e.key === "d") this.scrollBy(this.visible() >> 1);
      else if (ctrl && e.key === "u") this.scrollBy(-(this.visible() >> 1));
      else if (e.key === "pagedown") this.scrollBy(this.visible());
      else if (e.key === "pageup") this.scrollBy(-this.visible());
      else return;
    } else if (down) this.move(1, this.found.length);
    else if (up) this.move(-1, this.found.length);
    else return;
    cx.stop_propagation();
    cx.notify();
  }

  pickRow(t, ref, i) {
    const on = i === this.at;
    return h_flex()
      .id(`td-${i}`)
      .h(ROW_HEIGHT)
      .flex_none()
      .px(10)
      .gap(8)
      .items_center()
      .rounded(7)
      .cursor_pointer()
      .when(on, (el) => el.bg(t.hover))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.choose(ref, cx))
      .child(div().text_color(t.foreground).when(on, (d) => d.font_semibold()).child(ref.label))
      .child(div().text_size(11).text_color(t.accent).child(ref.kind))
      .when(ref.kind === "worktree", (el) => el.child(div().flex_1().truncate().text_size(11).text_color(t.dim).child(ref.dir)));
  }

  picker(t) {
    const found = this.found;
    const empty = this.error ?? this.status ?? (found.length ? null : "Nothing matches");
    return v_flex()
      .id("tri-diff")
      .size_full()
      .p(14)
      .gap(8)
      .bg(t.popover)
      .text_size(13)
      .on_key_down((e, cx) => this.key(e, cx))
      .child(div().text_size(11).text_color(t.dim).child(this.picked.length ? `A: ${this.picked[0].label}` : this.place.path ?? ""))
      .child(
        h_flex().h(36).flex_none().px(10).items_center().rounded(9).border_1().border_color(t.accent).bg(t.background)
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)),
      )
      .child(
        v_flex()
          .on_scroll_wheel((e, cx) => {
            this.top = Math.max(0, Math.min(Math.max(0, found.length - VISIBLE_ROWS), this.top + (e.delta.y < 0 ? 1 : -1)));
            cx.notify();
          })
          .children(found.slice(this.top, this.top + VISIBLE_ROWS).map((r, i) => this.pickRow(t, r, this.top + i))),
      )
      .when(Boolean(empty), (el) => el.child(div().px(10).text_size(12).text_color(this.error ? t.blocked : t.dim).child(empty)));
  }

  cell(t, c, conflict) {
    const bg = { add: t.ansi2 + "22", change: t.ansi3 + "22", del: t.ansi1 + "22" }[c?.kind];
    return div().flex_1().min_w(0).h(LINE_HEIGHT).px(6).truncate().when(Boolean(bg), (d) => d.bg(bg))
      .when(conflict, (d) => d.border_1().border_color(t.blocked))
      .text_color(c ? t.foreground : t.dim)
      .child(c?.text ?? "");
  }

  column(t, label, color) {
    return div().flex_1().min_w(0).px(6).truncate().text_size(11).text_color(color).child(label);
  }

  diff(t) {
    const [a, b] = this.picked;
    const rows = this.rows.slice(this.scroll, this.scroll + this.visible());
    const mark = (f) => (this.both?.has(f) ? t.blocked : t.dim);
    return h_flex()
      .id("tri-diff")
      .size_full()
      .gap(10)
      .p(12)
      .bg(t.popover)
      .text_size(12)
      .on_size_change((size, cx) => {
        this.height = size.height;
        cx.notify();
      })
      .on_key_down((e, cx) => this.key(e, cx))
      .child(
        v_flex().w(260).flex_none().min_h(0).gap(2).overflow_y_scroll()
          .children(this.files.map((f, i) =>
            h_flex().id(`tdf-${i}`).h(24).flex_none().px(8).gap(6).items_center().rounded(6).cursor_pointer()
              .when(i === this.file, (el) => el.bg(t.selected))
              .hover((s) => s.bg(t.hover))
              .on_click((_e, cx) => this.open(i, cx).then(() => cx.notify()))
              .child(div().flex_none().w(8).text_color(mark(f)).child(this.both?.has(f) ? "●" : ""))
              .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(f)))),
      )
      .child(
        v_flex().flex_1().min_w(0).min_h(0)
          .child(h_flex().h(22).flex_none()
            .child(this.column(t, `A  ${a.label}`, t.accent))
            .child(this.column(t, this.base ? `base  ${this.master} @ ${this.base.slice(0, 7)}` : "base", t.dim))
            .child(this.column(t, `B  ${b.label}`, t.accent)))
          .child(
            v_flex().flex_1().min_h(0).overflow_hidden()
              .font_family(settings().font_family ?? "JetBrains Mono")
              .on_scroll_wheel((e, cx) => {
                this.scrollBy(e.delta.y < 0 ? 3 : -3);
                cx.notify();
              })
              .children(rows.map((r) => {
                const conflict = r.a?.kind && r.a.kind !== "same" && r.b?.kind && r.b.kind !== "same";
                return h_flex().h(LINE_HEIGHT).flex_none().w_full()
                  .child(this.cell(t, r.a, conflict))
                  .child(this.cell(t, r.base))
                  .child(this.cell(t, r.b, conflict));
              })),
          )
          .child(div().h(18).flex_none().text_size(11).text_color(this.error ? t.blocked : t.dim)
            .child(this.error ?? this.status ?? (this.binary ? "Binary file" : `${this.scroll + 1}–${Math.min(this.rows.length, this.scroll + this.visible())} / ${this.rows.length}`))),
      );
  }

  render() {
    const t = theme();
    return this.stage === "diff" ? this.diff(t) : this.picker(t);
  }
}
