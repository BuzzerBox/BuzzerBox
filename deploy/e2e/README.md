# BuzzUI end-to-end test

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

The scenario opens a master, an audience screen and a virtual buzzer board as
three separate browser sessions. It imports a two-question text-only fixture
derived from [the example game](../test/example-game/Beispielspiel.json), checks
the buzzer lock and release, and plays through to a 2–1 result.

## Results and cleanup

Open `deploy/e2e/artifacts/playwright-report/index.html` for the report. Failed
tests attach screenshots of the three browser roles and a Playwright trace.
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
