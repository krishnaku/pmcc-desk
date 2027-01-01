# Task 1.1 · Development recorder design

A task enters the development process when specification begins and leaves when closure succeeds. The recorder preserves the observations needed to reconstruct that interval, examine individual review cycles, and price the recorded model usage later. The [task specification](../tasks/Task-1.1-record-task-history.md) defines scope and acceptance.

## Runtime and ownership

Use an on-demand CLI in PMCC development tooling, running on the project's existing Node.js runtime. Each invocation opens the local SQLite file, performs one operation and exits. It must work with the application stopped. Both the human-facing npm command and the hook entry point use the same recording and query code. Hooks can invoke Node directly.

| Producer | Responsibility |
| --- | --- |
| Specification workflow | Register the task when specification begins, associate later specification activity, attach the formal task number and mark readiness. |
| Task coordinator | Record actual workflow transitions, pass outcomes, owner feedback, merge when observed and successful closure. Persist the agents' concise decisions, findings, responses and evidence at handoff. |
| Codex hooks | Observe agent activity and model request attempts in associated task sessions and turns. Record available timestamps, identity, outcome and usage. |
| Recorder | Resolve the repository and task, validate and persist observations, and expose the history for inspection and export. |

## Storage and lifetime

Use one private SQLite database per local repository. On macOS use `~/Library/Application Support/PMCC Desk/task-history/<repository-id>/history.sqlite`. Resolve the repository ID consistently from the canonical Git common directory so all linked worktrees use the same file. Allow the walkthrough and automated tests to target a disposable database. The `path` command reports the resolved file.

Use short transactions for concurrent hook and coordinator writes. Commit a related observation and its links together. Use stable source identifiers or workflow operation IDs to recognize repeated delivery where possible. Preserve genuine retries as separate attempts. Report write failures and coverage gaps. A dry run must make no recorder writes, including database initialization. Record closure from the main checkout after successful cleanup.

## Records and relationships

| Record | Information to preserve |
| --- | --- |
| Task | Stable ID issued at specification start, title and optional formal number. Attach the number to the existing ID. |
| Lifecycle event | Task ID, event ID, occurrence and recording times in UTC, phase, functional round, pass identity and outcome as applicable. Record entry and exit for each visit, including waits, interruptions and amendments. |
| Journal entry | Task, round or pass, author role, timestamp, decision or finding, concise rationale, evidence and applicable revision. Link responses and resolutions to the original finding. |
| Agent execution | Task and pass when known, observed execution boundaries, role, session, turn or agent identifiers as available, model, provider and reasoning effort when known. |
| Request attempt | Observed start and end, execution or turn reference, model and outcome. Store the reported input, cached input, output, reasoning output and total token counts. Preserve missing counts as null and reported zeros as zero. |

Persist the observations as they occur. Derive phase durations at read time. A repeated code review has its own pass identity. A subsequent owner amendment starts another functional round. An open visit has an unknown end. Concurrent requests retain overlapping timestamps. For total task elapsed time use the interval from first specification to successful close. For token totals preserve subset semantics, including cached input within input and reasoning output within output.

## Attribution and privacy

Associate specification activity explicitly even before the task has a number. On start or resume, bind the relevant execution to the stable task ID and current round. Use observed session, turn and agent identifiers to connect request boundaries. A shared working directory or a nearby timestamp alone is insufficient to establish ownership. Where the installed runtime cannot reliably identify a role or pair two boundaries, preserve the known task observations and expose the gap. Exclude unrelated activity.

Store structured metadata and intentional engineering summaries. Keep raw prompts, transcript contents, tool output, credentials and brokerage data out of the records. Record meaningful decisions and supporting evidence in handoffs so the owner can inspect them after the agent session ends.

## Local access

| Command | Result |
| --- | --- |
| `npm run task-history -- show 1.1` | Chronological history of the task, with decisions and linked review exchanges grouped by round. |
| `npm run task-history -- usage 1.1` | Observed request counts and raw token usage by role and model, with missing or unresolved observations identified. |
| `npm run task-history -- export 1.1 --format jsonl` | Machine-readable records with stable IDs, relationships and UTC timestamps, sufficient to reconstruct repeated and open intervals. |
| `npm run task-history -- path` | Resolved database path for direct inspection with SQLite or PyCharm. |

Document the write commands used for specification registration and milestones alongside these read commands. Document hook trust and describe the fields actually observed in the live check. The first release supplies raw records for subsequent pricing and Presence Calculus analysis.
