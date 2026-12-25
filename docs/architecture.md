# Architecture

How the parts of the BuzzerBox software fit together. For setting it up on your computer, see the
[development setup](development.md).

```
 phone/tablet/notebook            the box (Raspberry Pi)                             TV on HDMI
┌──────────────────┐   WebSocket ┌──────────────────────────────────────┐ WebSocket ┌──────────────┐
│ client: /master  │◄───4201────►│ server/ (Node.js)                    │◄────────►│ client:      │
│ (Angular)        │   HTTP 4202 │  GameService – the game automaton     │          │ /screen      │
│                  │◄───────────►│  FileServer + StorageApi (media,games)│ HTTP 4202│ (Chromium    │
└──────────────────┘             │  serial-buzzers ext. ◄─ UART ── µC ◄── analog buzzers kiosk)   │
                                 │  UdpBuzzerService ◄── UDP 5005 ── wireless buzzers  └──────────────┘
                                 │  BuzzerProvisioningService ◄── USB ── a wireless buzzer to adopt
                                 └──────────────────────────────────────┘
                                   nginx serves the built client on port 80
```

- **`server/`** is the only source of truth for the game. All its services are singletons, reached with `X.get()`.
- **`client/`** is one Angular app with two lazy-loaded feature modules: `master/` (the host's pages) and `screen/`
  (the display; Chromium on the box opens `/screen/`). `/choose` lets a device pick its role. The client's
  `services/game.service.ts` holds the state and handles the packets for both roles (`useAsMaster()` /
  `useAsScreen()`).
- **`shared/`** has the packet types, enums and helpers both import through `shared/shared.ts`. Nothing links the
  three at build level; they import each other by relative path.
- **Extensions** add to the server and the client without changing their core, e.g. the analog buzzers
  (`serial-buzzers`); see [extensions](extensions.md).

## Packets

Everything between the server and the clients goes over **one WebSocket per client**, carrying JSON packets
`{packetType: EPacketTypes, …}`. `shared/enums/EPacketTypes.ts` lists the types; each has an interface `I…Packet` in
`shared/interfaces/`. Requests that need an answer get a `RESPONSE_PACKET` (`IResponsePacket`) with the type it
answers and whether it worked.

**Who may send what.** The server takes `REGISTER_MASTER`, `REGISTER_SCREEN`, `KEYPRESS_ON_SCREEN` and
`UPDATE_MEDIA_STATE` (a screen reports that its medium ended) from any connection. **Every other packet is only taken
from the master's connection** and ignored with a warning from others. There is one master and any number of screens.

**Adding a packet:**

1. Append a value at the **end** of `EPacketTypes`. The values are numbers, so inserting one would renumber the others
   and break a master and server of different versions.
2. Add its interface in `shared/interfaces/` and export it from `shared/interfaces.ts` (and a new enum from
   `shared/enums.ts`).
3. Handle it in `onPacket` of `server/services/game.service.ts`. A packet only the master may send goes below the
   `con !== this.webSocketConnectionMaster` check.
4. Handle it in the `switch` of the client's `GameService`.

**Keeping connections alive.** The server pings every connection every 10 s and drops those that don't answer, so a
master whose device left the WiFi doesn't block a new one. The client's `WebSocketService` reconnects whenever the
connection is lost and queues what is sent meanwhile. The server forgets a client with its connection, so after a
reconnect `GameService.onReconnected()` registers again: screens reload, a master in the setup registers again
(keeping its form), and a master in a game reloads and rejoins it.

During play, `ConnectionNoticeComponent` observes the local socket and the master's status separately. The first
message on a socket marks it connected. On disconnect, a transparent modal immediately blocks the master's controls,
including an open grading dialog. After three seconds of uninterrupted loss the affected device shows a notice.
Repeated connection attempts do not restart the delay. A device that is offline cannot know the master's current
status, so its own connection warning takes priority. The component goes away when the scores replace the game.

## The master PIN

Without a PIN, any device on the box's WiFi can become the master, or take over from it. `MASTER_PIN` in
`buzzerbox.txt` (4 to 8 digits; `none`, the default, turns it off, see [box settings](box-settings.md)) stops that.
`MasterAccessService` reads it from the file once, when the server starts (`BoxSettingsService.getStartupSetting()`), so
it doesn't depend on `buzzerbox-apply-settings` and also works on a box updated from an older image.

- A device that would become the master (no master connected, or `takeOver`) needs one of: the PIN in
  `IRegisterMasterPacket.pin`, a valid `masterToken`, or a connection from the box itself (127.0.0.1 or ::1, without
  `X-Forwarded-For`, `X-Real-IP` or `Forwarded`: the touch display). Otherwise the server answers with
  `RESPONSE_PACKET` `wasSuccessful: false` and `pinRefusal` (`required`, `wrong`, `tooManyAttempts` with
  `retryAfterSeconds`), closes the connection, and the current master stays. A device that is refused because another
  master is connected (no `takeOver`) gets the usual refusal, without `pinRefusal`.
- Wrong PINs are counted per address: after 5 the address waits a minute, twice as long after each further lock, up
  to 30 minutes. A right PIN forgets them.
- Every master gets **`MASTER_ACCESS`** (`IMasterAccessPacket`) with a token, also without a PIN. The client keeps it
  in `localStorage` (`buzzerbox-master-token`) and sends it with every `REGISTER_MASTER`, so a reconnect, a reload or a
  rejoin after `LOST_MASTER` doesn't ask again. A device that registers with the valid token keeps it; any other new
  master gets a new one, which ends the old one. The server keeps it in memory, so a restart asks for the PIN again.
- The client shows the PIN form on the refused master's page (`master-already-registered`) and doesn't retry by itself
  while it waits for it; `GameService.registerWithPin()` sends it once, with `takeOver` if the PIN was asked for a
  takeover.
- Extensions check the token with `IExtensionHost.isMasterToken()` or `GET /master/verify`, see
  [extensions](extensions.md#the-master).

## Game states

`GameService` on the server moves through `EGameStates`:

```
WAITING_FOR_MASTER → WAITING_FOR_SETUP → WAITING_FOR_START → PLAYING → END
                                                ↕
                                           LOST_MASTER
```

| From | Event | To |
|---|---|---|
| `WAITING_FOR_MASTER` | a master registers | `WAITING_FOR_SETUP` |
| `WAITING_FOR_SETUP` | `SETUP_GAME` | `WAITING_FOR_START` |
| `WAITING_FOR_SETUP` | the master disconnects | `WAITING_FOR_MASTER` |
| `WAITING_FOR_START` | `START_GAME` | `PLAYING` |
| `WAITING_FOR_START`, `PLAYING` | the master disconnects | `LOST_MASTER` |
| `LOST_MASTER` | the master comes back, or another device takes over | `WAITING_FOR_START` (and `START_GAME` again) |
| `PLAYING` | `END_GAME` | `END` |
| `END` | the master disconnects | `WAITING_FOR_MASTER`, and the screens reload |
| any state with a game | `RESET_SERVER` | `WAITING_FOR_SETUP` |

- **Setup.** In `WAITING_FOR_SETUP`, the server sends the master `PRESETUP_AVAILABLE_INFO` (the buzzers it can use).
  The master sets up a game with `SETUP_GAME` (`ISetupPacket`: teams, playable rounds, the `IGameStorageRef` to save to, the
  screen theme). As soon as the server confirms it, the client sends `START_GAME` by itself; there is no separate start
  page. The server verifies the selected version and saved position under the same lock used for draft
  writes. A changed or blocked version requires reloading before setup can succeed.
- **Team registration.** In quiz mode only the registered master may open or close a phase with
  `SET_TEAM_REGISTRATION` (`open`, `registrationId`) during `WAITING_FOR_SETUP`. The menu shares that state.
  The server sends `TEAM_BUZZERS_PRESSED` (`registrationId`, `buzzerType`, ordered `buzzerIds`) only to that master.
  UDP retains its acknowledgement and sorting rules. A phase change discards pending groups. Physical box presses
  release the controller immediately during setup. Virtual presses use the existing browser key setting.
  A disconnect or takeover clears registration. After acceptance the preparing master opens a new phase, even
  with no teams, and ignores stale events. Start closes the phase before confirmation. Cancellation opens a fresh
  phase. During play the first eligible press locks the buzzers as usual.
- **Teams before the game.** While the master enters the teams on *prepare game*, it sends them as `PREVIEW_TEAMS`
  (`IPreviewTeamsPacket`: the ticked teams with a name, their color, and `editing` for the one whose name field has the
  focus), 300 ms after the last change, and an empty
  list when it leaves the page. The server takes it only in `WAITING_FOR_SETUP` without an extension's mode, passes it
  on to the screens (also to one that registers later), and forgets it once the game is set up, a mode is switched on
  or the master's connection closes (then it sends the screens an empty list; a master that registers again sends the
  teams again). The screens' waiting page (`screen/connect`) shows them; the show themes highlight the team being edited.
- **Playing.** `SET_QUESTION`, `ANSWER_SET_STATE`, `GRADE_ANSWER`, `TEAM_SET_POINTS`, `MARK_TEAM`, `SET_BUZZER_LOCK`,
  `UNLOCK_TEAMS`, `TEAM_LOCKOUTS_CHANGED`, `UPDATE_TEAMS`, `UPDATE_MEDIA_STATE` and `SET_MEDIA_VOLUME` change it. A new game starts with a welcome screen
  with the buzzers locked until the master opens the first question. The server confirms navigation.
  `SET_QUESTION` changes the question within a round. At its last question `SET_ROUND` can enter the
  next round's intermission. Only starting the next round accepts buzzes again. Question commands
  identify the round, question and navigation revision to reject late messages. The shared
  `classicRules` implements navigation, scoring and buzzer eligibility independently of box modes.
- **Losing the master.** If the master's connection closes during a game, the server goes to `LOST_MASTER` and keeps
  the game. When that device comes back (it sends the same `masterId`, kept across reloads), it gets
  `NEW_MASTER_ACCEPTED` with the teams, rounds and `IGameState`, and the game goes on. Another device can only
  join as master with `takeOver`; the server then sends the old master `MASTER_TAKEN_OVER` and closes its connection.
  This also works while the old master is still connected. Without `takeOver`, a second master is refused.
  The server sends screens `MASTER_CONNECTION_STATUS` with `connected: false` on entering `LOST_MASTER` and
  `connected: true` on a successful `START_GAME`. Screens that join in between get `masterConnected` in
  `DATA_FOR_SCREEN`. This status is transient and stays out of saved games. The notice itself changes neither the
  buzzer lock nor media playback.
- **The master PIN.** With `MASTER_PIN` in `buzzerbox.txt` (see [master PIN](#the-master-pin) below), becoming the
  master and taking over need the PIN, so that a guest on the box's WiFi can't.
- **Ending.** `END_GAME` shows the end screen. `RESET_SERVER` (pause, discard, or *Reset server* on the home page)
  goes back to `WAITING_FOR_SETUP`; with `discardState`, the autosave deletes the state instead of keeping it.
- `WAITING_FOR_ACTION` is in the enum but not used.

**What the screens get.** The server pushes `DATA_FOR_SCREEN` packets with the teams, the question and `IGameState`:
the question number, the marked teams, the buzzer lock, the logged and revealed answers, the media state and volume,
the theme. Both sides keep `IGameState` up to date with `shared/helper/game-state.helper.ts`, so a screen that reloads
or a master that rejoins shows the same thing.

## Board rounds

A new game with a Jeopardy round needs a stored version. Under the draft writer's version lock the
server compares the complete playable definition, draws one question per tile for all boards, and
writes the initial state before acknowledging setup. If that write fails, preparation stays open.
Subsequent updates use the existing autosave service. On resume the server reads the stored progress
and maps team IDs by serial port or radio ID. Losing the picker requires a new selection.
A missing pending team returns the tile to the reading phase.

The host commands use the current navigation context and only the active master can send them.

| Command | Accepted transition |
| --- | --- |
| SET_PICKING_TEAM | Set or change the picker while showing the board. |
| SET_BOARD_PAGE | Select a valid page on every display. |
| SELECT_QUESTION | Open a fresh tile on that page with its preselected prompt. |
| OPEN_BUZZERS | Leave the reading phase and discard pending input. |
| GRADE_ANSWER | Grade the current team and attempt exactly once. |
| CLOSE_TILE | Close without a winner when no team is waiting for a grade. |
| SHOW_SOLUTION | Disclose the solution or correct choices for a closed tile. |
| RETURN_TO_BOARD | Clear the active question and leave the spent cell empty. |

`boardRules` accepts the first eligible press, independently of who selected the tile.
Wrong answers cost the full level value and release the buzzer for the remaining teams.
With the attempt limit enabled, the existing lockout mechanism excludes that team.
A correct answer awards the level value once and changes the picker. A hardware release
only clears a pending buzz. An open answer window returns to reading on master loss.
The master must release again after reconnecting. A pending grade survives.

`BOARD_STATE` advances the navigation revision on board actions. The master gets the
active question and private moderation details. The audience projection removes all pool
contents and draw maps and withholds the solution and correct choices until requested.
Screen initialization and navigation use the same filtering. A finished board can switch
rounds after the host returns to the grid. See [board state](game-file-format.md#board-state-in-format-5).

## Buzzing and grading in classic rounds

The server maps every input (below) to a team's buzzer and handles the lock itself:

1. A buzz from an unlocked buzzer that has a team **marks** that team and **locks** the buzzers.
2. The master grades the answer (`GRADE_ANSWER`, `EGradeResults`): correct, wrong or double. The points come from
   the question's `points` and the game's scoring (`shared/helper/scoring.helper.ts`): a correct answer adds them, a
   double one adds twice or one more, a wrong one subtracts the points, one point or nothing. Scores can go below zero.
3. A correct or double answer reveals the correct answers and keeps the lock; `IGameState.gradedTeamId` then
   remembers that the marked team's answer is graded (`GameStateHelper.applyGrade`, on the server and the clients), so
   the master doesn't offer to grade it again and releases without asking. Marking or unmarking a team, and a new
   question, clear it. A wrong one unmarks the team and releases the lock for the others.
   A question with several correct answer options (`GameStateHelper.isMultiAnswerQuestion`) goes on instead: a
   correct answer whose option the master picked reveals only that option, unmarks the team and releases the lock for
   eligible teams, until all correct answers are revealed; a correct answer without a picked option reveals none of them and
   keeps the lock. While some are left, the screens say that there are more to find and the master shows how many
   were found, e.g. "2 of 4 answers found" (`QuestionPaneComponent.getFoundAnswersText`).
4. Releasing from the master (`SET_BUZZER_LOCK` with `setLock: false`) also unmarks the team, like the release button
   on the box (the *soft release*).

### Team lockouts

With `scoring.lockAfterWrongAnswer` enabled, grading an answer as wrong adds its team to
`IGameState.lockedOutTeamIds` before releasing the buzz. Revealing an option or grading a correct
partial answer creates no lockout. Server-side input handling skips excluded teams even in a batch
of simultaneous radio presses. The first eligible press wins. Wireless state reports the effective
lock for each buzzer. A question change discards any pending radio window and clears all exclusions.

The general lock and the list of excluded teams are independent. If no team is eligible, the effective
lock stays set until a team becomes eligible again. A release only ends the current buzz. The active
master can send `UNLOCK_TEAMS` with a team ID or explicit `null` for all and the current lockout
revision. The server ignores stale revisions and broadcasts the complete list, revision, question number
and effective lock in `TEAM_LOCKOUTS_CHANGED`. Scores, a pending grade and a solved question are
unaffected by unlocking. Rejoining clients and saved games use the same question state.

## Buzzer input

### The box's analog buzzers (serial)

A microcontroller in the box reads the wired buzzers and talks to the Pi over the GPIO UART (`/dev/serial0`, 115200
baud: `/dev/ttyS0` on a Raspberry Pi 4 or CM4, `/dev/ttyAMA0` on a CM5; without the link, the server opens
`/dev/ttyS0`). The extension `serial-buzzers` (`server/extensions/serial-buzzers/`, see [extensions](extensions.md))
handles it: it presses the box's buzzers (`config.json`'s `buzzers`, which browser keypresses press too) for the bytes
it gets, and releases the microcontroller's lock whenever the buzzers are released anywhere else.

- **Microcontroller → Pi:** one byte per event: the buzzer's `byte` from `config.json` (`0x31`… for buzzers 1…), or
  `softReleaseByte` (`0x71`) for the release button.
- **Pi → microcontroller** (`MicroControllerSerialAdapter`): frames of three bytes `[command, parameter or
  stuffingBit, eol]`: `setBuzzer` (2) with the buzzer to light up, `softRelease` (1) to release the lock.
- **Heartbeat:** the server sends a lone `eol` byte (255) every `serial.heartbeatIntervalInMS`. If none arrives for 6 s,
  the box shows a lost connection (the dot of its 7-segment display).

With [BuzzerBox-Pro #29](https://github.com/BuzzerBox/BuzzerBox-Pro/issues/29), `03 ID FF` disables
an input and `04 00 FF` enables all inputs. ID is the numeric digit 0–9 decoded from the configured
ASCII byte. The server disables a newly excluded team before soft release. Removing an exclusion
enables all inputs and immediately disables those still excluded, without releasing a live buzz.
Opening the port performs the same sync. Each heartbeat repeats only current disables, covering a
controller reboot with the port still open. Ending or resetting the game clears hardware exclusions.

Older controllers can latch and light a disabled buzzer briefly. The server rejects the press and
immediately releases that controller if play is open. Classic sends `q` for both a physical release
and a soft release. Each pending software release consumes one echo for at most a heartbeat interval.
The protocol has no sequence IDs, so a missing echo and a physical release within that window can
be indistinguishable.

`ANALOG_BUZZERS=no` in `buzzerbox.txt` turns all of this off (through `/etc/buzzerbox/box.conf`, read by
`BoxSettingsService`): the extension then leaves the port alone, and the server offers none of the box's buzzers
(unless browser keypresses are on, in dev and the test environment). The extension registers the setting itself.

### Wireless buzzers (UDP)

ESP32 buzzers (Adafruit Feather V2 or Feather ESP32-S3) join the box's WiFi and send JSON packets to UDP port 5005
(`UdpBuzzerService`). They aren't configured anywhere: a buzzer appears when it sends heartbeats. Their firmware is in
[`firmware/wireless-buzzer/`](../firmware/wireless-buzzer/README.md), whose README documents the protocol from the
buzzer's side; **change both sides together**, in the same PR.

| Packet | Direction | Fields |
|---|---|---|
| `HB` | buzzer → box, every second | `id` (MAC), `lp` (its port), `seq`, `bat` (mV), `fw`, `col` (case color), `pct` (battery %, firmware 1.3.0 on an S3), and diagnostics `rr`, `up`, `wd`, `wr` |
| `PRESS` | buzzer → box | `id`, `n` (counts presses), `ts` (when, on the box's clock, in µs) |
| `STATE` | box → buzzer | `selected` (its team is marked), `locked`, `game` (a game is running), `st` (the box's clock in µs), `ack` (answers a heartbeat's `seq`), `pa` (answers a press's `n`) |

- The box answers every heartbeat and every press with a `STATE`, and sends one to all buzzers whenever the lock, the
  marked team or the game state changes. `game` keeps battery-powered buzzers awake during a game.
- `st` is `process.hrtime` since the server started. The buzzers follow it, so that `ts` is on the box's clock.
- A buzzer repeats a press until a `STATE` with its `pa` arrives, so the server takes each `n` once per buzzer.
- Presses that arrive within `pressCollectionWindowInMS` (50 ms) are compared by `ts` (0 means the first to arrive
  wins), and the earliest one whose buzzer has a team wins.
- A buzzer's ID is `udp:<MAC>` (`BuzzerHelper`). One that sends nothing, over the WiFi or over USB ([USB
  mode](#usb-mode)), for `heartbeatTimeoutInMS` is shown as offline
  but stays in the list, so the list only grows and each buzzer keeps its `buzzerIndex` while the server runs.
- The master gets the whole list in `AVAILABLE_BUZZERS` whenever it changes, also when a battery gets low
  (`batteryLowInMV`, with 100 mV of hysteresis).

**Colors and names.** A buzzer's case color (`BuzzerHelper.CASE_COLORS`) is stored on the buzzer and reported in
every heartbeat (`col`), so it becomes `IBuzzer.color`. The server copies it onto the team (`ITeam.color`), and the
screens' `TeamColorHelper` prefers it over the palette by position. The master does the same with its own teams when it
sets up a game (`GameService.setGameData`), since the server only sends them back when a buzzer's color changes. The client names wireless buzzers in the master's
language (`BuzzerNameHelper`): after the color ("Blauer Wireless Buzzer", with the end of the MAC if two share one),
or "Funkbuzzer" and the end of the MAC. A new team on a colored buzzer is named after the color ("Blau", "Blau 2",
`TeamHelper.makeDefaultName`), one on another buzzer "Team <n>", skipping names the other teams have. Teams that play
need distinct names (compared ignoring case and surrounding spaces): `TeamHelper.distinctNamesValidator` on the team
forms of `prepare-game` and `dialog-teams` blocks starting or applying while two have the same name.

### Adopting wireless buzzers over USB

A buzzer gets the box's WiFi when it is plugged into the box by USB and the master adopts it
(`BuzzerProvisioningService`). The server polls the serial ports every 2 s for `udpBuzzer.provisioning.usbIds` and
talks to a new one in text lines at 115200 baud:

```
box → buzzer:  BUZZ HELLO
buzzer → box:  BUZZ READY <mac> <firmware> {"ssid":…,"host":…,"port":…,"color":…}
box → buzzer:  BUZZ WIFI {"ssid":…,"pass":…,"host":…,"port":…,"color":…}      only when the master adopts it
buzzer → box:  BUZZ OK  |  BUZZ ERROR <reason>
```

- The JSON after `BUZZ READY` (firmware 1.1.0 and later) tells the WiFi the buzzer has, never its passphrase. If it is
  the box's, the master shows the buzzer as adopted already.
- A sleeping Feather V2 doesn't answer. After 2 s, a buzzer on one of `wakeUsbIds` is reset through RTS, which wakes
  it. The reset is done by a small `python3` ioctl helper, since serialport's `set()` fails on the CH9102 under Linux.
  A Feather ESP32-S3 can't be woken over USB, but stays awake while it is plugged into a host, and is never reset.
- The master gets the plugged-in buzzers in `USB_BUZZERS` (`IUsbBuzzer`: identifying → detected / no answer →
  adopting → adopted / failed) and adopts one with `ADOPT_USB_BUZZER` (with a case color). Only then does the server
  send the WiFi name, passphrase and its address, from `udpBuzzer.provisioning.settingsFile`.
- The master's home page shows one list (`master/wireless-buzzers`) that merges the USB buzzers with the online UDP
  buzzers by MAC.
- The port stays open until the buzzer is unplugged (one session per port), so that a buzzer that wakes up later is
  heard, and so that the game can go over it.

### USB mode

While a buzzer with firmware 1.4.0 or later is plugged into the box, the game goes over the cable instead of the
WiFi, which a busy WiFi can't delay or drop (`udpBuzzer.provisioning.usbMode`). The packets are the same JSON as over
UDP, as lines on the open session:

```
box → buzzer:  BUZZ LINK                     after BUZZ READY, and again while no packet came for 2 s
buzzer → box:  BUZZ PKT {"t":"HB",…}  |  BUZZ PKT {"t":"PRESS",…}
box → buzzer:  BUZZ PKT {"t":"STATE",…}
```

- Only the box sends `BUZZ LINK`, so on a computer the buzzer stays on the WiFi. Older firmware ignores it, and the
  server only sends it to 1.4.0 and later (`BuzzerHelper.supportsUsbMode`).
- `UdpBuzzerService` takes the packets from either way (`onUsbPacket`) and counts a buzzer as one, by its MAC: the
  answer to a packet goes back the way it came, and a press number counts once, whichever way it arrived. State
  changes go over USB while the buzzer played there in the last 3 s, and also over the WiFi while that works, since the
  server may notice a pulled cable later than the buzzer.
- The buzzer stays connected to the WiFi and sends a heartbeat there every 2 s, so the server knows its address and
  that the WiFi works (`IUsbBuzzer.isConnected`). Unplugged, or without an answer over USB for 3 s, it plays over the
  WiFi again right away; a press it sent over USB three times without an answer goes over the WiFi as well. A buzzer
  without the box's WiFi plays over USB too, just not once it is unplugged.
- The master sees how each buzzer plays: `IBuzzer.connection` (`usb` or `wifi`) in `AVAILABLE_BUZZERS`, and
  `IUsbBuzzer.isUsbLinked`, which the list shows on its USB and WLAN badges. On the play page, each team card on a
  wireless buzzer shows it as a small icon (`usb`, `wifi`, or `wifi_off` while offline; `TeamCardComponent`).
- The port of a Feather ESP32-S3 drops DTR when the server closes it or stops (`hupcl`; a Feather V2 keeps its lines,
  which lead to its reset), so the buzzer knows that no one reads. The buzzer doesn't wait more than 50 ms for room
  in its serial buffer and drops a line that doesn't fit; each `BUZZ` line starts with a newline, so the server finds
  the next one after a line that was cut off.
- The clock: the buzzer takes the time of a heartbeat over USB once the line went out and the time of the answer when
  its first character arrives, so the round trip stays even although the heartbeat line is longer than the answer.

### Browser keys

With `enableBrowserKeypressEvents` (dev and test only), a screen sends key presses as `KEYPRESS_ON_SCREEN`. Both the
screen and the server check the setting.

## Games and storage

A game is a folder with versions, states and media, on the box (`storage.boxPath`) or on a USB stick
(`buzzerbox-games/` on every folder of `storage.usbPath`). The [game file format](game-file-format.md) describes the
files. Saving a playable draft as an unplayable one creates a new version. Started versions stay
immutable. A new draft containing a Jeopardy round can coexist with playable earlier versions.

- `StorageService` implements the storage; `StorageApiService` serves it as a REST API under `/storage` on the file
  server's port. The routes are listed in `shared/helper/storage-api.helper.ts`. `copy-questions` copies questions of
  another game's version by question ID (`StorageService.copyQuestions`, for the editor's `DialogCopyQuestionsComponent`) with their
  media into a game: a file keeps its path unless the game has a different file there, then it takes the first
  numbered name that is free or holds the same content (compared byte by byte), and a slideshow its folder alike.
- **Every request needs a token** (header `X-BuzzerBox-Token`), which the master gets in `STORAGE_ACCESS` when it
  registers, and which is revoked when it leaves. Downloading an archive, which the browser does without the header,
  takes a one-time ticket instead.
- **Autosave.** `SETUP_GAME` names the state to play (`IGameStorageRef`). `AutosaveService` writes it one second after
  the last change, and retries if the stick was pulled out. It reports to the master in `AUTOSAVE_INFO`, which the
  toolbar shows. Pausing keeps the state, discarding deletes it.
- **Clock.** The box has no battery-backed clock and no internet. `ClockService` takes the master's time from
  `REGISTER_MASTER` for the timestamps it saves.

On the client, `setup` is the editor (rounds, pools and reserves), `prepare-game` chooses the teams and the
theme and creates or continues a state, and `game-list`, `media-browser`, `game-import` and `storage-manager` handle
the rest. `Rounds.playable` applies media defaults and resolves paths on assigned classic questions and tile pools
before `SETUP_GAME`. Storage and transfers use `Rounds.groups` to include unassigned questions and
all tile pools. Screens receive a public projection. Notes stay private and board solutions require explicit disclosure.

## Media

`FileServerService` serves the USB sticks (`fileServer.localPath`, `/media/pi` on the box) under `/media`, and the
box's own games under `/media/BuzzerBox`. **Only files with a media extension are served**
(`shared/services/file-extensions.service.ts`), so versions and states, which hold the answers, can't be read there.
A GET on `/media` returns a tree of the sticks.

| Kind | Extensions |
|---|---|
| Images | `.png .jpg .jpeg .gif .bmp .webp .avif` |
| Video | `.mp4 .m4v .webm` |
| Audio | `.mp3 .wav .ogg .m4a` |

Video and audio are handled alike ("playable"). Every screen plays the medium itself, with
`@videogular/ngx-videogular`. The master controls it with `UPDATE_MEDIA_STATE` (play, pause, reset, fullscreen, the
slide of a slideshow) and `SET_MEDIA_VOLUME`; the server stores both in `IGameState` and forwards them to all screens
and the master. A screen whose medium ended reports `FINISHED`, which can show the question or answers that wait for
it (`EQuestionAnswerStates.WAIT_FOR_MEDIA`).

## Screen themes

The master chooses the look in *Prepare game*. The built-in ID travels in `ISetupPacket.themeId` and
`IGameState.themeId`. For an event design this is its base ID. The optional `customTheme` snapshot holds
the overrides and image references described in [Game file format](game-file-format.md#screen-designs).

- `client/src/app/themes/screen-themes.ts` is the registry: `studio` (dark, the default), `daylight` (light) and
  `classic` (the look from before themes). A missing or unknown ID means the default.
- `ScreenThemeHelper` resolves a theme and sets `<html data-screen-theme="…">`.
- `classic` uses the screen components' original `:host(.screen)` CSS.
- The others are *show* themes: rules under `:host(.screen.show)`, with colors and fonts from `--bb-*` variables in
  `themes/design.ts`. They add team colors, the buzz banner, grade flashes and counting points, a crown, A–D answer
  badges, a progress bar, the branded waiting screen and the podium.
- The waiting screen's logo breathes (`BreathHelper`): for a minute after the screen changes, then it rests. It runs at
  25 frames a second, as Web Animations keyframes sampled from CSS's ease-in-out and held until the next one. A
  running animation makes Chromium draw a whole frame each time; at the display's 60 frames a second, the idle box ran
  at 78 °C. Keep further idle animations on the screens short, or at a low frame rate, for the same reason.
- The master stays light. The editor runs the same Connect and Play components in a same-origin frame
  with a local sample game in place of GameService. Only this frame receives drafts and temporary image URLs.
  It boots without the router, kiosk controls or WebSocket service.
- Selecting a design publishes `PREVIEW_TEAMS.display` even with no teams. The server sends the same selection to
  late arrivals. Cancelling preparation restores the last played design. Setup sends `DATA_FOR_SCREEN.display`
  and stores the last design in memory until the next game or a server restart. Reconnecting screens get that
  server state. Images are loaded from the media server. No image bytes travel over the WebSocket.
- `themes/design.ts` defines both palettes, computes the derived colors and installs defaults under the
  built-in selectors. Extension styles can still supply their own variables. The editor accepts hex colors
  and locally bundled fonts. The screen clears inline overrides on return to a built-in theme.
- Rubik, Roboto and Material Icons are bundled in `angular.json`. Build output uses `fonts/` because
  a reverse proxy sends `/media*` to the file server.

### Theme storage API

All template operations use the existing master token under `/storage/locations/:location`.

| Method and suffix | Operation |
| --- | --- |
| `GET /themes` | Read the templates on the box or a mounted stick |
| `PUT /themes`, `PUT /themes/:id` | Create or replace a template using multipart field `design` (JSON) and optional `logo` and `background` files |
| `DELETE /themes/:id` | Delete the selected template |
| `GET /themes/:id/archive`, `POST /themes/import` | Export a gzip archive or import one as a new independent template |
| `POST /games/:game/theme` | Check a snapshot, resolve its linked pictures and optionally copy them before starting the game |

The public `/media/themes/:location/:id/:file` endpoint serves content-addressed images. Copied images
use the usual game media URL. The master offers a retry, another theme or explicit continuation when
pictures are missing. During play a failed request falls back to the base background or hides the corner logo.

## Languages

The UI is in English (the default, until the master chooses a language) and German.

- The texts are in `client/src/i18n/de.json` and `en.json`: nested keys, `{{parameters}}`, and `.one`/`.other` pairs for
  texts with a number. `i18n.spec.ts` checks that both have the same keys and parameters. They are bundled, not
  fetched, so the box shows them right away.
- Templates use Transloco's pipe (`{{'common.cancel' | transloco}}`, with `TranslocoModule` imported). Code uses `t()` and
  `tn()` of `app/i18n/i18n.ts`, which need no injection, so helpers can use them.
- **Keep the key, not the translated text**, in fields and state, and translate where it is shown, so it follows a
  change of the language.
- `LanguageService` holds the language and remembers it in `localStorage`. The master chooses it (on `/choose` and in
  its toolbar), and `GameService.setLanguage()` sends `SET_LANGUAGE`, also on every registration. The server keeps it
  and passes it on to every screen, also to one that connects later.
- The server's own messages (storage and update errors) are only in English.
- **A new language** needs its file, an entry in `LanguageHelper.LANGUAGES` (`shared/`), `TRANSLATIONS` and
  `LANGUAGE_NAMES` in `i18n.ts`, and a locale in `FormatHelper`.

## Updates

The server looks for update bundles on the sticks while no game is set up (`UpdateService`), tells the master in
`UPDATE_INFO`, and installs one on `INSTALL_UPDATE` through the root helper `buzzerbox-update`. See
[operations](operations.md#update-bundles).
