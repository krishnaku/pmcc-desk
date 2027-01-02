# Local task history

The recorder uses the installed Node.js runtime and runs with the app stopped. Run commands anywhere in the project or its linked worktrees. Read structured output with `npm run --silent` to omit npm's banner.

```sh
npm run --silent task-history -- path
npm run --silent task-history -- show 1.1
npm run --silent task-history -- usage 1.1
npm run --silent task-history -- export 1.1 --format jsonl
```

The macOS database lives at `~/Library/Application Support/PMCC Desk/task-history/<repository-id>/history.sqlite`. The ID is derived from the canonical Git common directory. The history remains available from `main` after the task branch and worktree are removed. Set `PMCC_TASK_HISTORY_DB` to an absolute scratch file outside the repository's worktrees for a disposable run. The recorder creates its database with mode `0600` and creates missing directories with mode `0700`. `path` and read commands do not initialize a database. An override should point to a location you control and trust.

## Use the task commands

Run the commands in Codex chat. Use the agreed title when opening a specification. The coordinator calls the recorder as part of each operation.

| Owner command | Recorded result |
| --- | --- |
| `$task new 1.1` | Reserves one stable ID and creates the empty final spec. A retry with the same title preserves the file and the first specification start. |
| `$task start 1.1` or `$task 1.1` | After preflight, ends specification and starts implementation. A blocked start leaves specification open. |
| `$task 1.1 resume` | Starts the next eligible implementation pass after the existing resume gates. Retains prior functional rounds. |
| `$task 1.1 accept` | Records acceptance after the verified checkpoint. |
| `$task 1.1 close` | Records merge when the exact task tip is verified in main, and closure once worktree and branch cleanup succeed. |

The task skill describes the [internal recorder calls](../../.agents/skills/task/SKILL.md#record-task-history). The coordinator runs `new`, `start`, `resume`, `accept`, and the pass `event` and `journal` operations at the corresponding transitions. Internal calls assume the relevant Git checkout and preserve the existing task gates. An already-running unregistered task gets a bootstrap record whose specification start is unknown.

Each visit has its own ID within its phase and round. Start the next pass with a fresh ID. Use `--at` with an ISO-8601 timestamp and timezone when entering an observed event later. Both occurrence and recording times are UTC. An optional `--revision` names the applicable commit, spec revision, or reviewed tree.

Dry runs skip recorder writes. The close preview skips recorder calls. A recorder error is reported separately from the task outcome.

Use journal entries for intentional handoff summaries. A finding entry's `--id` equals its `--finding`. Subsequent entries reuse the finding ID and get distinct entry IDs.

```sh
npm run --silent task-history -- journal 1.1 --round 1 --pass review-1 --id F1 --finding F1 --kind finding --role reviewer --summary "Missing failure recovery" --evidence "fixture.txt" --revision <reviewed-tree>
npm run --silent task-history -- journal 1.1 --round 1 --pass implement-2 --id F1-response --finding F1 --kind response --role implementer --summary "Kept the original fixture on failure" --evidence "failure-path regression"
```

Use `verification` and `resolution` for the corresponding follow-ups, and `decision` without a finding ID for other decisions. Keep summaries and supporting evidence concise. Use references and observed results. Omit raw prompts, transcripts, tool output, credentials, and brokerage data.

## Enable Codex observations

A local trusted Codex project can load the repository's `.codex/hooks.json`. Open `/hooks` in the CLI, inspect the project commands and trust the exact definitions for the events you want enabled. Check trust again after a definition changes. The hook entry point invokes Node directly. It works outside the app and without installed npm packages. The CLI may read project hook definitions from the main checkout of a linked worktree. [Codex hooks documentation](https://learn.chatgpt.com/docs/hooks)

For automatic attribution, put the ordinary task command on the first prompt line. Once the number is registered, the submit hook binds the observed session and turn to that task, including after resuming in a new session. The task command uses runtime session and turn IDs when available to refine the current round and pass. The first registration and resume can have attribution gaps where the hook or command cannot identify the exact turn or round. Unrelated turns and dry runs are excluded. Subagent starts in different bound rounds, passes or turns have distinct execution IDs. An unbound subagent observation can inherit task attribution from an unambiguous open execution.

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

Codex CLI 0.180.0 ran an ordinary `$task start 71.2` turn in a disposable repository with an isolated Codex configuration and a loopback Responses fixture. Both request hooks reported `session_id`, `thread_id`, `turn_id`, `model`, `kind`, `request_id`, and `attempt_number`. The post hook also supplied `response_id`, `status` and `token_usage`. The recorder paired the two boundaries and kept the completed attempt's 20 input, 0 cached input, 7 output, 2 reasoning output, and 27 total tokens. The payload also exposed the optional cache-write count. The native task command identified the coordinator turn automatically. The attempt did not expose provider or reasoning effort. The smoke check covered the main turn. Subagent identity links, failed attempts, retries, interruptions and missing usage were exercised with deterministic hook fixtures.
