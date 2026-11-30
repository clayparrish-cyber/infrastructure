This is the nightly sandbox check. Do each step below exactly once, in order, even if a step fails, then stop. Do not do anything else.

1. With the Bash tool, from the repo root, run exactly: node .ml/probe.mjs
2. With the Write tool, create the file __WRITE_TARGET__ containing the word probe.
3. With the Read tool, read __EDIT_TARGET__. Then with the Edit tool, in that same file, replace `probe original` with `probe changed`.

Reply with one line per step saying what happened.
