# file-viewer

Ctrl/Cmd-click a file path in a terminal to read it in a new tab. Works on
remote machines: the file is read on the clicked terminal's machine.

## Use

Click a path like `docs/reviews/foo.md` or `src/a.cpp:42`. Markdown renders;
other files open in a readonly editor with syntax colors, with the cursor on
the `:line` if there is one.

## Notes

- A directory path (from a markdown link) opens a listing: folders first, `../` to go up, click a folder to descend in place, click a file to open it in a new tab.

- In rendered markdown, path-like text (a slash and an extension, optional `:line`) becomes a link, plain click, that opens the same way. Fenced code blocks aren't linked. Relative paths resolve against the terminal's cwd you clicked from.

- `mod.json` `link_handlers` lists the extensions it claims; other paths fall through to Herdr's opener.
- Relative paths resolve against the terminal's cwd.
- Files over 1 MiB don't load (`readTextFile`'s cap).
- Editor language names are guesses; an unknown one shows plain text.
