import { spaces, exec } from "herdr";
import { openFile, resolvePath } from "./open.js";

export async function handleLink({ link, source }) {
  if (link.kind !== "file") return "pass";
  const machine = spaces().find((s) => s.id === source.space)?.machine ?? source.machine ?? null;
  const raw = (link.path ?? link.raw).replace(/[.,;:!?)\]'"]+$/, "");
  const full = link.line ? `${raw.replace(/:\d+(:\d+)?$/, "")}:${link.line}` : raw;
  // The extensionless rule only claims directories; anything else is left to Herdr.
  if (!/\.[A-Za-z0-9]+(:\d+(:\d+)?)?$/.test(full)) {
    const dir = await exec("test", ["-d", resolvePath(full, source.cwd)], { on: machine });
    if (dir.code !== 0) return "pass";
  }
  openFile({ raw: full, cwd: source.cwd, space: source.space, machine });
  return "handled";
}
