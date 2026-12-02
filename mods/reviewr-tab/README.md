# reviewr-tab

Opens [herdr-reviewr](https://github.com/persiyanov/herdr-reviewr) in a new tab
named `reviewr`, at the focused space's folder. It has no UI: it opens the tab
and closes itself.

## Use

`ctrl-space r` (the leader's `r` binding in `../leader/main.js`).

## Notes

- Needs the `herdr-reviewr` binary on `PATH` (a release binary, not the plugin:
  the plugin only runs under the terminal `herdr`).
- Outside the terminal `herdr` it runs standalone: diffs, comments, search and
  the PR tab work, but Send, the last-turn scope and its toggle key don't. Copy
  comments to the agent by hand.
- The tab runs `exec herdr-reviewr`, so quitting it closes the tab.
- A space with no folder (home) opens at the pane's cwd instead.
