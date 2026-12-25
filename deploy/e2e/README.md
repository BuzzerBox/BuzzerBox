# BuzzUI end-to-end tests

Run from the repository root with Docker Desktop in Linux container mode or a
Linux Docker Engine with Compose. The first build downloads the pinned images
and npm dependencies.

```sh
docker compose -f deploy/e2e/compose.yml up --build --abort-on-container-exit --exit-code-from playwright
```

Compose builds the application from the working tree and runs Chromium inside
the Playwright container. The services share a private network with no published
ports. The game server uses temporary storage that starts empty on every run.
You can leave your usual BuzzUI instance running.

The quiz test opens a master, an audience screen and a virtual buzzer board as
three separate browser sessions. It imports a two-question text-only fixture
derived from [the example game](../test/example-game/Beispielspiel.json), checks
the buzzer lock and release, and plays through to a 2–1 result.

The [round tests](../../docs/tests/client/e2e/CE0031.md) cover scoring across rounds, intermission,
reconnect and reserves. The [editor tests](../../docs/tests/client/e2e/CE0034.md) cover board editing,
pool transfers, version protection and archive and JSON transfers. The [board tests](../../docs/tests/client/e2e/CE0040.md) exercise tile selection, scoring, reconnects,
media, themes and paging. To run these groups on their own,
use a dedicated project and clean up that same project afterwards.

```sh
docker compose -p buzzui-rounds -f deploy/e2e/compose.yml build
docker compose -p buzzui-rounds -f deploy/e2e/compose.yml run --rm playwright npm test -- tests/rounds.spec.ts tests/round-editor.spec.ts tests/jeopardy.spec.ts
docker compose -p buzzui-rounds -f deploy/e2e/compose.yml down
```

The [lockout tests](../../docs/tests/client/e2e/CE0021.md) use the unchanged sample for legacy
behavior and derived copies with a one-point deduction and team lockouts. They cover editing and
reimporting the scoring rule, exclusions on both displays, individual and collective unlocking,
deferred grading, multiple correct answers, question changes, reloads and saved games.
Run just these scenarios in a separate Compose project from the repository root.

```sh
docker compose -p buzzui-lockouts -f deploy/e2e/compose.yml build
docker compose -p buzzui-lockouts -f deploy/e2e/compose.yml run --rm playwright npm test -- tests/lockouts.spec.ts
docker compose -p buzzui-lockouts -f deploy/e2e/compose.yml down
```

Run one suite at a time because the host artifact and simulated USB directories are shared.
The [server tests](../../docs/tests/server/unit/SU0015.md) simulate serial frames and controller
reconnects. Physical checks on both generations of firmware belong in
[#197](https://github.com/BuzzerBox/BuzzerBox/issues/197).

The registration tests start with an empty selection or a saved game. They cover
focus during team entry and theme editing, manual exclusions, reconnection,
a cancelled media warning and the transition to normal quiz scoring. Physical
controller checks are tracked in [#197](https://github.com/BuzzerBox/BuzzerBox/issues/197).

The connection tests reuse the quiz across Studio, Daylight and Classic. They
cover a master returning or handing over to another device, a short reload,
an interruption while grading, a screen joining late, an isolated screen outage,
both devices disconnecting and a regular game ending. Playwright interrupts
individual WebSockets at `/ws` while the real server and other devices keep
running. These tests exercise recovery after a detected disconnect. They do
not measure how long a WiFi failure takes to detect.

The theme suite uses the real editor, private preview, virtual buzzers and multiple screens. The runner
generates deterministic PNG fixtures with asymmetric color fields and transparency. It samples the
rendered PNG screenshot in Chromium, away from antialiased edges, and checks geometry and computed styles.
The runner creates a simulated stick under `artifacts/usb/`, which is mounted at the server's media root.
It moves the stick out of view during the test and removes its own fixture directory afterwards.
Keep this directory free of personal data. No access to host USB devices or the Docker socket is required.

To run this suite alone in a fresh stack from the repository root:

```sh
docker compose -f deploy/e2e/compose.yml build
docker compose -f deploy/e2e/compose.yml run --rm playwright npm test -- tests/themes.spec.ts
docker compose -f deploy/e2e/compose.yml down --remove-orphans
```

Keep the single worker. The server hosts one game at a time, so each test
imports its own copy of the quiz and discards any unfinished game afterwards.

### If Docker runs out of address pools

If network creation fails with `all predefined address pools have been fully
subnetted`, choose a private subnet unused by Docker and your host. This
PowerShell example passes it to Compose for one run only. Replace the sample
subnet if needed. The usual cleanup command still applies.

```powershell
'{"networks":{"default":{"ipam":{"config":[{"subnet":"10.245.210.0/28"}]}}}}' |
  docker compose -f deploy/e2e/compose.yml -f - up --build --abort-on-container-exit --exit-code-from playwright
```

## GitHub Actions

[Playwright E2E](https://github.com/BuzzerBox/BuzzerBox/actions/workflows/e2e.yml)
runs the full suite on pull requests and pushes to `main` that touch the client,
server, shared code, E2E setup, workflow or build inputs. The
[path filters](../../.github/workflows/e2e.yml) skip Markdown, firmware and
unit-spec-only changes. GitHub evaluates the entire PR diff. New runs supersede
older runs of the same PR. Each qualifying push to main runs independently.
The check is advisory.

Under **Actions → Playwright E2E → Run workflow**, select a branch and choose
`all` (default), `quiz` (the complete game), `connection` (interruptions and
recovery) or `themes` (event designs). Manual runs bypass path filters. Each run builds the checked-out
revision with Docker Bake using the Compose definitions. Each image has its own
GitHub Actions build cache. Each game server starts with empty temporary storage.

Open the run summary for counts, duration and failed tests. Each documented
failure links to the test catalog at the tested commit. Download the
`playwright-<suite>-<run>-<attempt>` artifact from the summary or **Artifacts**.
Extract it and open `playwright-report/index.html`. Use the trace viewer,
screenshots, `test-results/`, `results.json` and `compose.log` to investigate.
Diagnostics are retained for 7 days on success and 30 days on failure.
If setup or build fails before reports exist, check the failed step's log.

CI saves Compose logs before removing the E2E containers and network, including
after a failed test. Cancelled runs may have incomplete diagnostics.

## Results and cleanup

Open `deploy/e2e/artifacts/playwright-report/index.html` for the report, including
screenshots of the notices on the master and in all three screen themes. Failed
tests attach screenshots of the open browser roles and a Playwright trace.
The report links to the trace viewer. Raw test output is in
`deploy/e2e/artifacts/test-results/`. The Playwright container runs as root, so
on a Linux host these files belong to root; remove them with `sudo rm -rf
deploy/e2e/artifacts` if needed.

Compose stops the other services when Playwright exits. The stopped containers
retain their logs. To save the logs alongside the browser artifacts, run this
before removing the containers:

```sh
docker compose -f deploy/e2e/compose.yml logs --no-color > deploy/e2e/artifacts/compose.log
```

Remove the stopped containers and private network when finished. The reports
remain on the host.

```sh
docker compose -f deploy/e2e/compose.yml down --remove-orphans
```
