// Git for the three-way diff, on this computer or a machine (a space's
// `machine`) through herdr-core. A "side" is a worktree (its working tree,
// uncommitted changes included) or a branch (its tip).

import { exec } from "herdr";

const TIMEOUT_MS = 20000;

async function git(place, dir, args) {
  const r = await exec("git", ["-C", dir, ...args], { on: place.machine ?? undefined, timeout: TIMEOUT_MS });
  if (r.code !== 0) throw new Error(r.stderr.trim() || `git ${args[0]} exited ${r.code}`);
  return r.stdout;
}

const lines = (s) => s.split("\n").filter(Boolean);

// Worktrees first, then local branches no worktree has checked out.
export async function listRefs(place) {
  const out = await git(place, place.path, ["worktree", "list", "--porcelain"]);
  const trees = out.split("\n\n").filter(Boolean).map((block) => {
    const f = Object.fromEntries(lines(block).map((l) => [l.split(" ")[0], l.slice(l.indexOf(" ") + 1)]));
    const branch = f.branch?.replace(/^refs\/heads\//, "") ?? null;
    return { kind: "worktree", label: branch ?? `(detached ${f.HEAD?.slice(0, 7)})`, dir: f.worktree, rev: f.HEAD, branch };
  });
  const taken = new Set(trees.map((t) => t.branch));
  const names = lines(await git(place, place.path, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]));
  const branches = names.filter((n) => !taken.has(n)).map((n) => ({ kind: "branch", label: n, dir: place.path, rev: n }));
  return [...trees, ...branches];
}

export async function defaultBranch(place) {
  try {
    return (await git(place, place.path, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"])).trim();
  } catch {
    for (const name of ["main", "master"]) {
      try {
        await git(place, place.path, ["rev-parse", "--verify", "--quiet", name]);
        return name;
      } catch {}
    }
    throw new Error("No main or master branch");
  }
}

// The commit all three share, so master moving on doesn't show as a change in both.
export async function commonBase(place, master, a, b) {
  return (await git(place, place.path, ["merge-base", "--octopus", master, a.rev, b.rev])).trim();
}

// A worktree diffs its working tree against the base; a branch diffs its tip.
const diffArgs = (side, base) => (side.kind === "worktree" ? [base] : [base, side.rev]);

export async function changedFiles(place, side, base) {
  const out = await git(place, side.dir, ["diff", "--no-renames", "--name-only", ...diffArgs(side, base)]);
  return lines(out);
}

export async function fileDiff(place, side, base, file) {
  return git(place, side.dir, ["diff", "--no-renames", "-U1000000", ...diffArgs(side, base), "--", file]);
}
