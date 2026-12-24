# Development setup

How to run the BuzzerBox software on your own computer, without a box.

## What you need

- Node.js 24 and npm, as on the box. Node.js 22.12 or later in the 22.x series also works for the Docker builds.
- Chrome, for the client's tests
- `socat`, only if you want the virtual serial port for the box's analog buzzers

The repository has three TypeScript parts that are **not linked at build level**: `server/` and `client/` are npm
projects of their own, and both import `shared/` and `config.json` by relative path.

## First start

```sh
cp config.dev.json.example config.dev.json
```

`config.dev.json` is not in git, but the server and the client both import it, so **neither builds without it**. It
holds what differs on your computer from a box, see the [configuration reference](configuration.md#layers).

**Server**, in `server/`:

```sh
npm install
npm run startDev
```

`startDev` opens the virtual serial port (which needs `socat`), compiles the server to `server/dist/` and runs it in
dev mode. Without `socat`, run `npm run transpile && npm start -- --dev=1` instead: everything works but the analog
buzzers over serial.

Because `shared/` and `config.json` are compiled in, the entry point is `server/dist/server/main.js`. Both config
files are compiled into `dist/` as well, so **after changing one, run `npm run transpile` again** before you restart
the server.

**Client**, in `client/`:

```sh
npm install
npm start
```

This serves the app at http://localhost:4200 and reloads it when a file changes. Open `/master` in one window and
`/screen` in another, or pick the role on the start page.

| Command (in `client/`) | What it does |
|---|---|
| `npm start` | `ng serve` on port 4200 |
| `npm run build` | The production build, to `client/dist/client` |
| `npm run buildDev` | A development build |
| `npm test` | The specs, in Chrome |
| `npm run lint` | angular-eslint |

## Buzzers without a box

**In the browser.** In dev mode (`enableBrowserKeypressEvents`), a screen takes key presses as buzzers: the keys `1`
to `9` and `0` are the ten buzzers of `config.json`, and `Q` is the release button of the box. The window with the
screen needs the focus. The start page also offers the *Virtual dev board*, which has a button for each buzzer.

**Over the virtual serial port.** `scripts/open_serial.sh` links `/tmp/ttyV0`, which the server reads in dev mode, to
`/tmp/ttyV1`. `scripts/send_serial.sh` is a menu that writes the bytes of the buzzers and of the release button to
`/tmp/ttyV1`, like the box's microcontroller does.

**Wireless buzzers over UDP.** A wireless buzzer isn't configured anywhere: it shows up when it sends heartbeats to
port 5005. To simulate one, send its packets with `nc`:

```sh
# a buzzer with the MAC address AA:BB:CC:DD:EE:01 reports in; repeat it at least every 5 s to keep it online
echo '{"t":"HB","id":"AA:BB:CC:DD:EE:01","seq":1,"bat":3900,"fw":"1.3.0","col":"#1e88e5"}' | nc -u -w1 localhost 5005
# it is pressed
echo '{"t":"PRESS","id":"AA:BB:CC:DD:EE:01","n":1,"ts":0}' | nc -u -w1 localhost 5005
```

Each press needs a new `n`, since the server takes every `n` only once per buzzer. The
[architecture](architecture.md#wireless-buzzers-udp) describes the packets.

**USB mode.** The server only looks at serial ports with the buzzers' USB IDs (`udpBuzzer.provisioning.usbIds`), so a
virtual port isn't found. Try it with a real buzzer (firmware 1.4.0 or later) plugged into your computer: the server
log says *plays over USB* when it switched, and *plays over WiFi* after you unplug it.

On macOS, node-serialport often hands over what a buzzer sends only when the server writes to the port next (it waits
for the port with `uv_poll`, which macOS doesn't report reliably for serial devices). Over USB, heartbeats and presses
then arrive in bursts, one or more seconds late. Linux, which the box runs, isn't affected; pyserial on macOS isn't
either. So judge the timing of USB mode on the box, not on a Mac.

**Adopting a real wireless buzzer.** To give a buzzer on your desk your own WiFi instead of a box's, point
`udpBuzzer.provisioning.settingsFile` in `config.dev.json` at a file like this (`wireless-buzzers.dev.conf` is ignored
by git for this purpose), with your computer's address in that network:

```
WIFI_SSID=YourWiFi
WIFI_PASSPHRASE=its password
SERVER_IP_ADDRESS=192.168.1.23
```

## Games and media

In dev mode, the box's own games are in `server/box-storage/`, and `server/media/` stands for the place where the box
mounts USB sticks: **each folder in it is one stick**. Both are ignored by git.

```
server/media/DevStick/             a stick named "DevStick"
  buzzerbox-games/                 its games
  Audio/, Images/, …               its other media, which can be copied into a game
  updates/                         update bundles, which the master offers to install
```

`deploy/test/example-game/Beispielspiel.json` is a small game that you can upload under *Manage games*.

## Designing event screens

Open *New game* or *Continue game*, choose a quiz and select *Create custom theme*. Preview the waiting
screen, question and podium privately, including portrait orientation and either two or eight sample teams.
Choose *Save and select* to show the design to guests. *Save as* creates an independent copy on the selected
storage location. To take a design to another box, use *Export theme* and *Import theme*.

Upload PNG, JPEG or WebP from the master device or select an image from a USB stick on the box. Each input is
limited to 16 MiB and 40 megapixels. The browser preserves aspect ratio and transparency. Standard fits
logos into 1024 × 1024 and backgrounds into 1920 × 1080 (rotated for portrait). High doubles both limits.
Original retains the uploaded bytes. Reopening a saved template loads the previously saved resolution.
Keep the source file to restore higher resolution later. A low contrast warning allows saving.

For the physical checks tracked in [#197](https://github.com/BuzzerBox/BuzzerBox/issues/197), verify the editor on
the box touchscreen, legibility on a projector, logo placement with all buzzers occupied, USB removal in both
image modes and the default waiting screen after a cold restart. Use a game on the box and a theme on USB.

## Tests and lint

The [test catalog](tests/README.md) links documented test IDs to their procedures, expected results and source files.

The server uses Node's test runner for theme storage and archive tests. Run `npm ci` and `npm test` in
`server/`. The command compiles TypeScript first. Tests use disposable directories, require no running
server and currently run locally.

The [Playwright quiz test](../deploy/e2e/README.md) plays a two-question quiz with the
master, an audience screen and the virtual dev board, each in its own browser session, against production builds
of the server and the client. It needs Docker and runs from the repository root:

```sh
docker compose -f deploy/e2e/compose.yml up --build --abort-on-container-exit --exit-code-from playwright
```

[Playwright E2E](../deploy/e2e/README.md#github-actions) runs on relevant pull requests and pushes to main.
The tests find controls by their German texts (`client/src/i18n/de.json`) and CSS classes. Update the
locators in `deploy/e2e/tests/` when those change.

The client's specs run with Karma and Jasmine:

```sh
npm test                                                                  # all, watching, in a Chrome window
npx ng test --watch=false --browsers=ChromeHeadless                      # once, without a window
npx ng test --include src/app/services/game.service.spec.ts              # one spec
```

Run the client suite with the game server stopped. Unknown elements and property bindings fail tests.
Import the required Angular modules, or stub complex child components with the inputs and outputs their parents use.

Unit tests also fail if they try to open a browser WebSocket, even when RxJS catches the error.
Use [provideTestGame](../client/src/testing/game.ts) with per-test overrides for components.
For service tests, simulate the transport and advance retries with a fake clock.

Angular destroys the test module and its fixtures after each spec and reports teardown errors as test failures.
Release subscriptions, listeners and timers in the component or service that owns them. Tests that construct
instances directly are responsible for their cleanup.

**Replay a Jasmine test order**

Karma prints the actual seed at the end of each run, for example `Jasmine execution seed: 12345`.
Jasmine assigns test IDs in registration order. The Karma configuration sorts the discovered spec files
before registration so the same seed produces the same order. Jasmine chooses a random seed by default.

To reproduce a run, use the same revision and test selection and copy the seed exactly, including any
leading zeros. Restart a running watch process after changing the variable.

From `client/` in PowerShell, set the seed for the run and clear it afterwards.

```powershell
$env:JASMINE_SEED = '12345'
npx ng test --watch=false --browsers=ChromeHeadless
Remove-Item Env:JASMINE_SEED
```

In a POSIX shell, set it for one command with `JASMINE_SEED=12345 npx ng test --watch=false --browsers=ChromeHeadless`.

`npm run lint` reports about 200 errors, mostly `prefer-standalone` and `prefer-inject`. Compare the count before
and after your change.

Two things to know when you write a spec:

- TestBed in Angular 21 is zoneless by default, but the app runs with zone.js. A spec of a component that updates
  itself from timers or subscriptions needs `provideZoneChangeDetection()` in its providers, or it fails with
  `ExpressionChangedAfterItHasBeenCheckedError`.
- `src/test.ts` gives every spec the app's texts in German, so a component can use the `transloco` pipe without
  importing anything, and texts can be checked as German.

## Texts and languages

Every text of the UI is in `client/src/i18n/de.json` and `en.json`. A new text needs a key in both; a spec checks
that they have the same keys and parameters. See [languages](architecture.md#languages) for how templates and code
use them.

## Wireless buzzer firmware

The firmware of the wireless buzzers is in [`firmware/wireless-buzzer/`](../firmware/wireless-buzzer/README.md). It
needs [PlatformIO](https://platformio.org/) and is built from that directory:

```sh
cd firmware/wireless-buzzer
pio run                    # build for the Feather V2 (-e feather_s3 for the Feather ESP32-S3)
pio run --target upload    # flash over USB
pio test -e native         # tests of lib/buzzer_core on this computer
```

Its version is `FIRMWARE_VERSION` in `include/config.h`, separate from the box's `version.json`. A change to the UDP or
USB protocol changes the firmware and the server (`UdpBuzzerService`, `BuzzerProvisioningService`) in the same PR.
To try a buzzer against a dev server, see [Buzzers without a box](#buzzers-without-a-box) and
`udpBuzzer.provisioning.settingsFile` in the [configuration](configuration.md).

## Building what runs on a box

- `scripts/create-installation-files.sh` builds the client and the server into `install/.assets/compilations/`.
- `scripts/create-update-bundle.sh` packs that into an update bundle, see [operations](operations.md#update-bundles).
- `provisioning/image/build.sh` builds the image of a box, see [provisioning](../provisioning/README.md).

## Accepting board rounds on a physical box

Use the [hardware checklist](https://github.com/BuzzerBox/BuzzerBox/issues/197) for the physical
checks associated with [#120](https://github.com/BuzzerBox/BuzzerBox/issues/120). Run once with wired
inputs and once with wireless buzzers. Record the controller firmware, server revision and result.

1. Choose a tile and press before release. Verify that no team is marked and the first eligible
   press after release works. Check the same behavior on the board and during intermission.
2. Grade the first team as wrong. Check the full deduction, team indicators and LEDs. Press that
   button again, then another one. The second team must be able to answer immediately. Older
   controllers may light briefly on an excluded press but must release it.
3. Use the physical release button during a live buzz. Verify that scores and exclusions stay
   intact. Repeat without a live buzz and verify that a reading or closed tile stays locked.
4. Reconnect the master during an open window and during a pending grade. Check manual reopening,
   preserved pending grades and the same prompt. Advance to another tile and check that all teams
   can compete after release. Record any delayed input from the previous tile.
