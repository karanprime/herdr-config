# tri-diff

A three-way diff in three columns: side A, the base, side B. A side is a
worktree (its working tree, uncommitted changes included) or a local branch.
The base is the commit master, A and B share, so master moving on doesn't show
as a change on both sides.

## Use

`ctrl-space d` (the leader's `d` binding in `../leader/main.js`). It works on
the focused space's repo, on whatever machine the space lives on. Pick A, then
B. A line both sides changed is outlined.

| Key | Action |
|---|---|
| typing | Filter worktrees and branches while picking |
| `↓` / `ctrl-n` / `ctrl-j` | Next worktree, branch or file |
| `↑` / `ctrl-p` / `ctrl-k` | Previous |
| `Enter` or click | Pick; click a file to show it |
| `ctrl-d` / `ctrl-u`, `PgDn` / `PgUp`, wheel | Scroll the file |
| `Esc` | Close |

## Notes

- Master is `origin/HEAD`, else `main`, else `master`.
- Files are those either side changed from the base; `●` marks files both changed.
- A worktree's untracked files aren't shown (git doesn't diff them).
- Git runs on the space's machine through herdr-core, so nothing is installed
  there beyond git.
