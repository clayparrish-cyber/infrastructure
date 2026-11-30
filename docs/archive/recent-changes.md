# Archived Recent Changes

Entries moved out of the "Recent Changes" section of `CLAUDE.md` to keep it at 5. Newest first.

- **2026-04-13** — Pipeline cost optimization: ~$450/mo → ~$100-140/mo. Schedule 7x→4x/week (Sun/Mon/Wed/Fri). Commit gate skips orchestrator when all projects quiet. 4 specialist agents moved to on-demand. Capacity cap 8→5. Daily ops consolidated from 3 agents to 1 (`daily-ops-combined.md`). Sunday ops consolidated (`weekly-ops-combined.md`). Health-check job removed (folded into daily ops). Portfolio audit monthly. Managed pipeline schedule disabled (dry-run was costing $1-3/night).
- **2026-04-09** — Marketing automation workflow moved out of infrastructure to clayparrish-cyber/mainline-apps (the repo that owns the worker code).
- **2026-04-01** — Fixed auto-triage gap: human-created work items now start at "triaged" instead of "discovered".
- **2026-03-17** — Agent infra upgrade: budget observability, entity grouping, persistent agent memory.
