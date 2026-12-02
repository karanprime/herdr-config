import { run } from "herdr";

const SUFFIX = /:(\d+)(?::\d+)?$/;

export function resolvePath(raw, cwd) {
  const p = raw.replace(SUFFIX, "");
  return p.startsWith("/") || p.startsWith("~/") || !cwd
    ? p
    : `${cwd.replace(/\/$/, "")}/${p.replace(/^\.\//, "")}`;
}

export function openFile({ raw, cwd, space, machine }) {
  const line = Number(raw.match(SUFFIX)?.[1]) || null;
  const path = resolvePath(raw, cwd);
  run("tab.new", {
    name: path.split("/").filter(Boolean).pop() || "/",
    space,
    mod: "file-viewer",
    props: { path, line, machine, cwd, space },
  });
}
