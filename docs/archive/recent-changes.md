# Archived Recent Changes

Entries moved out of the "Recent Changes" section of `CLAUDE.md` to keep it at 5. Newest first.

- **2026-04-21** — Worker silent-failure capture (PR #15 at clayparrish-cyber/infrastructure, open). Both worker failure paths in `work-loop-manager.sh` (empty claude -p output, timeout/crash) now capture `$output_file.stderr` (truncated to 4KB), exit code, and duration into `agent_runs_v2.error_details` — JSONB column already existed per `dashboard/supabase/migrations/20260206000000_autonomous_org_foundation.sql`, just never populated. Also de-silenced the `agent_runs_v2` INSERT: non-2xx HTTP responses are now logged locally instead of `> /dev/null 2>&1`-ed. Stderr now also surfaces in `work_items.execution_log` so CC dashboards show real diagnostics instead of hardcoded "Worker timed out or crashed" strings. Closes CC `d5ab142b`.
- **2026-04-09** — nightly-review.yml fully migrated from GH_PAT → GitHub App auth. Created App "mainline-nightly-review" (ID 3331983) installed on all 7 project repos. PAT trap durably gone.
- **2026-04-13** — Pipeline cost optimization: ~$450/mo → ~$100-140/mo. Schedule 7x→4x/week (Sun/Mon/Wed/Fri). Commit gate skips orchestrator when all projects quiet. 4 specialist agents moved to on-demand. Capacity cap 8→5. Daily ops consolidated from 3 agents to 1 (`daily-ops-combined.md`). Sunday ops consolidated (`weekly-ops-combined.md`). Health-check job removed (folded into daily ops). Portfolio audit monthly. Managed pipeline schedule disabled (dry-run was costing $1-3/night).
- **2026-04-09** — Marketing automation workflow moved out of infrastructure to clayparrish-cyber/mainline-apps (the repo that owns the worker code).
- **2026-04-01** — Fixed auto-triage gap: human-created work items now start at "triaged" instead of "discovered".
- **2026-03-17** — Agent infra upgrade: budget observability, entity grouping, persistent agent memory.
