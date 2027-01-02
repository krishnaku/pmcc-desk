# Local task history

The recorder uses the installed Node.js runtime and runs with the app stopped. Run commands anywhere in the project or its linked worktrees. Read structured output with `npm run --silent` to omit npm's banner.

```sh
npm run --silent task-history -- path
npm run --silent task-history -- show 1.1
npm run --silent task-history -- usage 1.1
npm run --silent task-history -- export 1.1 --format jsonl
```

The macOS database lives at `~/Library/Application Support/PMCC Desk/task-history/<repository-id>/history.sqlite`. The ID is derived from the canonical Git common directory. The history remains available from `main` after the task branch and worktree are removed. Set `PMCC_TASK_HISTORY_DB` to an absolute scratch file outside the repository's worktrees for a disposable run. The recorder creates its database with mode `0600` and creates missing directories with mode `0700`. `path` and read commands do not initialize a database. An override should point to a location you control and trust.

## Record workflow observations

Run registration when specification starts, even before numbering. Use a distinct local registration key and reuse it on retry. The returned UUID can be used in place of the formal number in all commands. If adopting an already-running task with an unknown start time, register with `--bootstrap` to record the gap.

```sh
npm run --silent task-history -- register --key task-history-spec --title "Record task history"
npm run --silent task-history -- number <task-id> 1.1
npm run --silent task-history -- event 1.1 specification end --outcome ready
npm run --silent task-history -- event 1.1 implementation start --round 1 --visit implement-1
npm run --silent task-history -- event 1.1 implementation end --round 1 --visit implement-1 --outcome complete
npm run --silent task-history -- event 1.1 verification start --round 1 --visit check-1
npm run --silent task-history -- event 1.1 verification end --round 1 --visit check-1 --outcome failed
```

Replace `<task-id>` with the returned ID. Each visit has its own ID within its phase and functional round. Start the next pass with a fresh ID. Record outcomes such as `passed`, `changes-requested`, `interrupted`, or `blocked` when observed. Leave an unobserved end open. The phase values are `specification`, `implementation`, `verification`, `code-review`, `owner-review`, `amendment`, `acceptance`, `merge`, and `close`. Use `--at` with an ISO-8601 timestamp and timezone when entering an observation later. Both occurrence and recording times are normalized to UTC. An optional `--revision` can name the relevant commit, spec revision, or reviewed tree. Recording an identical observation again preserves the first timestamp.

The coordinator records successful acceptance with `event 1.1 acceptance mark --visit acceptance --outcome accepted --round 1`. Record a merge when observed with `event 1.1 merge mark --visit merge --outcome observed --round 1`. If the merge time is known, pass it via `--at`. Otherwise the event marks when the merge was observed. The close script records the apply attempt and records `closed` only after worktree and branch cleanup succeed. It prints a recorder coverage warning if recording fails and preserves the cleanup result. The close preview and workflow dry runs skip instrumentation. Write commands accept `--dry-run` to skip database access entirely.

Use journal entries for intentional handoff summaries. A finding entry's `--id` equals its `--finding`. Subsequent entries reuse the finding ID and get distinct entry IDs.

```sh
npm run --silent task-history -- journal 1.1 --round 1 --pass review-1 --id F1 --finding F1 --kind finding --role reviewer --summary "Missing failure recovery" --evidence "fixture.txt" --revision <reviewed-tree>
npm run --silent task-history -- journal 1.1 --round 1 --pass implement-2 --id F1-response --finding F1 --kind response --role implementer --summary "Kept the original fixture on failure" --evidence "failure-path regression"
```

Use `verification` and `resolution` for the corresponding follow-ups, and `decision` without a finding ID for other decisions. Keep summaries and supporting evidence concise. Use references and observed results. Omit raw prompts, transcripts, tool output, credentials, and brokerage data.

## Enable Codex observations

A local trusted Codex project can load the repository's `.codex/hooks.json`. Open `/hooks` in the CLI, inspect the project commands and trust the exact definitions for the events you want enabled. Check trust again after a definition changes. The hook entry point invokes Node directly. It works outside the app and without installed npm packages. The CLI may read project hook definitions from the main checkout of a linked worktree. [Codex hooks documentation](https://learn.chatgpt.com/docs/hooks)

Add an attribution marker on the first line of a task-associated Codex prompt. Use the task UUID during specification, and use either that ID or its number afterward. Omit the optional pass when the turn spans several activities.

```text
PMCC task history: 1.1 round 2 pass review-1
Resume the recorded review.
```

The `UserPromptSubmit` hook uses the marker to associate the exact turn. It discards the prompt. A prompt containing `dry run only` does not establish a turn binding or record activity. Alternatively, bind exact session and turn IDs using `bind 1.1 --session <session-id> --turn <turn-id> --round 2 --pass review-1 --role coordinator`. For a dedicated synthetic or task-only session, `--entire-session` can replace `--turn`. The submit hook enrolls each normal prompt turn, while dry runs skip enrollment. Remove that scope with `unbind 1.1 --session <session-id> --entire-session` before moving on to unrelated work. Use unbound turns for dry runs or launch the CLI with `PMCC_TASK_HISTORY_DRY_RUN=1` to disable recorder access for all hooks in that run. The explicit `bind` command also accepts model, provider and reasoning effort when known. Subagent starts in different bound rounds, passes or turns have distinct execution IDs. An unbound subagent event can inherit task attribution from an unambiguous open execution. Sessions and turns without an explicit or observed agent link are excluded.

## Interpret the export

Each JSONL line is a JSON object. The first line has `type: "task"`, `schema_version: 1`, `id`, `title`, and nullable `number`. Subsequent lines contain `id`, `task_id`, `type`, `occurred_at`, `recorded_at`, and fields by type.

| Record type | Fields and relationships |
| --- | --- |
| `lifecycle` | `phase`, `boundary` (`start`, `end`, or `mark`), `round`, `visit_id`, outcome on end or milestone, and optional revision. A visit key is task, round, phase and visit ID. |
| `journal` | Round, pass, role, `entry_id`, `finding_id`, kind, summary, evidence and revision. Join a follow-up to its finding by task, round and finding ID. |
| `agent_execution` | Codex source, round and pass when known, session, thread, turn and agent identifiers, `execution_id`, start or end, outcome, role, model, provider and reasoning effort. An execution ends when its stop is observed. |
| `request_boundary` | The same attribution metadata, start or end, a pairable `attempt_id` or null, available source request, attempt, response and delivery identifiers, request kind, outcome, normalized `token_counts` and an allowlisted `source_usage`. |
| `session_activity` | Source event and its available session, turn and task attribution. An interruption here is an observed turn interruption. The coordinator records a phase outcome separately when known. |

Hook occurrence time is local receipt time because the documented observations have no independent request timestamp. Use matched start and end observations for intervals. A missing boundary means the duration is unknown. Distinguish total task time from individual, possibly overlapping visits. Total task time spans the first specification start through successful close.

The usage report groups by observed role, model, and provider. It lists paired attempts, end observations, unidentified starts, and missing boundaries or usage. A start without a stable identifier may correspond to a recorded end. Count those as separate observations when reconciling coverage, and avoid adding unidentified starts to end observations as though each represented a distinct request. Retries with source attempt identities remain separate, and identical deliveries with identity are deduplicated. When a post event has no attempt identity, its response ID can deduplicate deliveries within the observed session, turn and agent scope. It does not supply a start boundary. Occurrences without source identifiers cannot be deduplicated reliably. Unpaired end observations still carry their reported usage.

A missing token count is null and a reported zero is zero. The report sums only observed values for each token field. Cached input is a subset of input and reasoning output is a subset of output. Do not add these subsets to the totals. `source_usage` preserves the supported flat counts and nested `input_tokens_details.cached_tokens` and `output_tokens_details.reasoning_tokens` counts when supplied. It also retains reported `cache_write_input_tokens` separately. There is no billing estimate.

The lifecycle and hook fixtures exercise a disposable Git repository, linked worktrees, a failed and retried cleanup, a review correction, an amendment and a resumed turn. Hook coverage begins when the runtime loads and trusts the definitions and a task is associated. Attempts before those milestones may be missing. An event source that supplies no linkable identifier cannot be assigned by timestamp or working directory.

### Installed CLI smoke check

Codex CLI 0.180.0 ran a marked turn in a disposable repository with an isolated Codex configuration and a loopback Responses fixture. Both request hooks reported `session_id`, `thread_id`, `turn_id`, `model`, `kind`, `request_id`, and `attempt_number`. The post hook also supplied `response_id`, `status` and `token_usage`. The recorder paired the two boundaries and kept the completed attempt's 20 input, 0 cached input, 7 output, 2 reasoning output, and 27 total tokens. The payload also exposed the optional cache-write count. The attempt had no observed role, provider or reasoning effort. The smoke check covered the main turn. Subagent identity links, failed attempts, retries, interruptions and missing usage were exercised with deterministic hook fixtures.
