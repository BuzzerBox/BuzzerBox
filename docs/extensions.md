# Extensions

The server and the client can be extended without changing their core: an extension adds a kind of buzzer, pages,
cards, themes, box settings or texts. This repository holds the core and the extensions it builds with; a build with
other extensions keeps the core as it is and only lists different ones.

So far there is one extension, `serial-buzzers`: the analog buzzers of the BuzzerBox Classic, wired to the box and read
by its microcontroller on the serial port. It is still built in here (see [Plan](#plan)).

## Server

An extension implements `IServerExtension` (`server/extensions/server-extension.ts`): an `id` and `start(host)`.
`startServer(extensions)` in `server/app.ts` starts the server's services and then each extension, once; one that throws
while it starts is logged and left out. `server/main.ts` starts the server with `BUILT_IN_EXTENSIONS`
(`server/extensions/built-in-extensions.ts`); a build with other extensions has a `main.ts` of its own that calls
`startServer()` with its list. Which modes the box runs comes from the box's settings, see
[Modes of the box](#modes-of-the-box).

An extension only talks to the game through the `IExtensionHost` it gets in `start()`:

| Method | What it does |
|---|---|
| `getBoxBuzzers()` | The buzzers of the box: those of `config.json`'s `buzzers`, in its order, with IDs that stay the same while the server runs |
| `enableBoxBuzzers()` | Offers the box's buzzers to the master. Without it, the master only offers them while browser keypresses are on (`enableBrowserKeypressEvents`, dev and the test environment). |
| `pressBuzzer(buzzerId)` | The first eligible press marks its team and locks the buzzers. A return value of `true` requests immediate release of the source controller, including an excluded input while play is open. |
| `onBuzzerLockoutsChanged(callback)` | Receives the complete list of excluded buzzer IDs. Changing this list leaves a current buzz intact. |
| `releaseFromBox(extensionId)` | The release on the box (its button) released the buzzers, like the master's release |
| `onLockReleased(callback)` | Called whenever the buzzers are released, with the ID of the extension that released them (from `releaseFromBox`), or `undefined` for the master and the game (a new question, a wrong answer, a reset) |
| `getBoxSetting(key)` | A setting of `buzzerbox.txt` as the box applied it when the server started |
| `registerPacketHandler(type, handler, options)` | Handles the extension's own packets, see [Packets](#packets) |
| `sendToMaster(packet)`, `sendToAllScreens(packet)` | Sends packets |
| `isGameRunning()` | A game is set up and not over yet |
| `getActiveExtension()` | The extension whose [mode](#modes) is on, or `null` for the quiz |
| `isModeEnabled(mode)` | Whether the box runs that mode, see [Modes of the box](#modes-of-the-box) |
| `isMasterToken(token)` | Whether the token is the master's, see [The master](#the-master) |

`serial-buzzers` (`server/extensions/serial-buzzers/`) shows how they fit together: on a box with analog buzzers
(`ANALOG_BUZZERS` isn't `no`), it enables the box's buzzers and opens the serial port. A buzzer's byte from the
microcontroller becomes `pressBuzzer()` of the box's buzzer with that `byte` in `config.json`, and the release button's
byte becomes `releaseFromBox()`. On every other release it sends the microcontroller the `softRelease` command, since
the microcontroller locks the buzzers in hardware.

## Packets

The core's packet types are `EPacketTypes`, numbered from 0. An extension numbers its own from
`PacketTypeHelper.FIRST_EXTENSION_PACKET_TYPE` (1000), so the core can add types without clashing with them; it picks a
range of its own and keeps its numbers, like the core. Its packets are `IGamePacket`s with such a `packetType`.

The server hands a packet of a registered type to its handler, with whether the master sent it. Like the core's
packets, it only takes them from the master, unless the handler was registered with `isFromScreens`: then also from the
screens that registered. A connection that registered as neither, e.g. a device on the box's WiFi that only opened the
WebSocket, is never heard. A packet of
a type that no extension registered is ignored. The client sends and receives them like any other packet.

## The master

Only the master may control the game, and with `MASTER_PIN` only a device that knows the PIN can become the master
(see [architecture](architecture.md#the-master-pin)). An extension that accepts commands from pages or a server of its
own can check the same thing: every master gets a **master token** (`MASTER_ACCESS`), valid until another device
becomes the master or the server restarts, also while the master's connection is lost.

- **On the client,** `GameService.getMasterToken()` (or `observeMasterToken()`) gives it to the extension's pages,
  which send it along to their server, like the storage token. It is `null` on screens and on a device that isn't
  the master.
- **In the game server,** an extension checks it with `IExtensionHost.isMasterToken(token)`. Its packets don't need
  that: the server only takes them from the master anyway (see [Packets](#packets)).
- **From a server of its own on the box** (e.g. behind the box's nginx), it asks the game server on the file server's
  port (4202): `GET /master/verify` with the token in the header `X-BuzzerBox-Master-Token` answers `204` if it is the
  master's and `403` if not. It only answers the box itself (127.0.0.1 or ::1), and only requests that no proxy passed
  on (`X-Forwarded-For`, `X-Real-IP` or `Forwarded`), so that nobody on the WiFi can try tokens. `MasterAccessHelper`
  (`shared/`) has the path and the header.

```sh
curl -s -o /dev/null -w '%{http_code}' -H "X-BuzzerBox-Master-Token: $TOKEN" http://127.0.0.1:4202/master/verify
```

## Data in games

`IGameDefinition.ext` (a version of a game) and `IGameState.ext` (the progress of a game, which its saved state holds)
are for extensions: objects by extension ID, e.g. `{"serial-buzzers": {…}}`. The core keeps them as they are: the
editor saves a version's `ext` again when it saves a new version, the server stores and imports it, and the state is
saved as a whole.

## Box settings

An extension's settings of `buzzerbox.txt` are `IBoxSettingDefinition`s (key, default, valid values and the setting
they follow), registered with `BoxSettingsHelper.register()` on the server (in `start()`) and on the client (through
`boxSettings`, see below). The definition lives in `shared/`, so both register the same one; e.g.
`shared/extensions/serial-buzzers/analog-buzzers.setting.ts`.

The box's own scripts apply and write `buzzerbox.txt` (`buzzerbox-apply-settings`, `buzzerbox-settings.sh`) and must
know the setting as well; see [box settings](box-settings.md). They still know `ANALOG_BUZZERS` themselves. Any other
extension declares its settings to them in a file of its own, `/etc/buzzerbox/settings.d/<id>.conf`, which its
install hook (`hooks/post-install.d/`, see [builds with other extensions](#builds-with-other-extensions)) writes as
root. Each line is a setting: its key, its default and the pattern its value must match (a bash extended regular
expression, which the extension anchors itself), separated by tabs; lines starting with `#` are comments:

```
KARAOKE_MAX_PLAYERS	2	^[1-4]$
```

- `buzzerbox-apply-settings` takes such a key from `buzzerbox.txt` when its value matches the pattern (else the
  default, logged like the core's), and writes every declared setting to `/etc/buzzerbox/box.conf`, with its value or
  default. The extension's server or service reads it there when it starts.
- `buzzerbox-settings.sh` lets the master change it (with `EDIT_IN_MASTER=true`), checked against the same pattern.
- A key must be upper case (`[A-Z][A-Z0-9_]*`). A key of the core's, one another file declared already, and one whose
  default doesn't match its pattern are ignored. Use the same rules in the `IBoxSettingDefinition`'s `isValid`.
- `buzzerbox-apply-settings` comes with the box's image, not with an update bundle: a box from an older image leaves
  the declared settings out of `box.conf` until it gets a newer image, so the extension needs a default of its own.

## Client

An extension's client part is an `IClientExtension` (`client/src/app/extensions/client-extension.ts`), listed in
`CLIENT_EXTENSIONS` in `client/src/app/extensions/extensions.ts`. A build with other extensions replaces that file with
its own list through `fileReplacements` in its `angular.json`; the file must export `CLIENT_EXTENSIONS` and
`registerClientExtensions()`.

| Part | Where it shows |
|---|---|
| `masterRoutes` | Pages under `/master/`, after the core's, while no game is set up and no [mode](#modes) is on; like those, they should use `RouteGuard` |
| `mode` | A [mode](#modes) that takes over the master and the screens, with its button on the home page |
| `publicRoutes` | Pages outside `/master/` and `/screen/`, e.g. for guests on the box's WiFi; their paths should start with the extension's ID. The box's touch display doesn't show them (`touchDisplayGuard`). |
| `homeCards` | Standalone components, shown as cards on the master's home page after the core's |
| `screenThemes` | Looks for the screens, after the core's (see [screen themes](architecture.md#screen-themes)); their CSS variables come with the extension's styles |
| `boxSettings` | Settings of `buzzerbox.txt`, registered in `BoxSettingsHelper` |
| `boxSettingGroups` | Groups of settings on the master's settings page, each after the group named in `after` |
| `translations` | Texts by language, merged into the app's. An extension keeps its own under `ext.<id>.` so they never clash with the core's. |

`registerClientExtensions()` registers the box settings and merges the texts; `main.ts` calls it before the app starts,
and `test.ts` before the specs run.

## Modes

An extension can take over the box's master and screens for something other than the quiz, e.g. another game on the
same TV: its `mode` (`IClientExtensionMode`) has a button on the master's home page (`icon`, `titleKey`, `textKey`) and
pages of its own for the master (`masterRoutes`, under `/master/`) and for the screens (`screenRoutes`, under
`/screen/`). The first route of each, which must not have parameters, is where they go when the mode is switched on.

- The button calls `GameService.setActiveExtension(id)`, which sends `SET_ACTIVE_EXTENSION`. The server takes it only
  from the master, only while no game is set up, and only for an extension it started that says it has a mode
  (`IServerExtension.hasMode`), so an extension with a mode needs a server part with `hasMode: true`, even one whose
  `start()` does nothing. It keeps the mode and sends it to the master and to every
  screen, and also to each one when it registers, so a reloaded screen and a master that rejoins show the mode's pages
  again.
- While a mode is on, the route guards only let the master and the screens open its pages, and the server refuses to
  set up a game. The core puts its guards in front of the mode's routes itself.
- The mode's own pages switch it off again with `GameService.setActiveExtension(null)`; the master then shows its home
  page, and the screens the quiz's.
- A mode that this build of the client doesn't know shows the quiz's pages.
- **The TV's resolution:** a mode that draws more than the quiz may ask for less than `SCREEN_MODE` while it is on,
  e.g. 1280×720 on the Raspberry Pi, with `IServerExtension.screenMode()`. It returns a value in `SCREEN_MODE`'s format
  (`1280x720@60`, or `auto`), or `undefined` for `SCREEN_MODE`. The server asks it after `start()` and whenever the mode
  is switched on, and `ScreenModeService` writes the answer to `screenModeFile` (`/run/buzzerbox-server/screen-mode`,
  the server unit's `RuntimeDirectory`); a value `SCREEN_MODE` wouldn't take is ignored with a warning. The box's kiosk
  reads that file every two seconds and sets the resolution on the TV (only one the TV offers, like `SCREEN_MODE`), and
  `SCREEN_MODE` again when the quiz is on or the server stopped. The TV is black for a moment while it switches, and the
  screen's page gets a resize. To let the box decide, the extension reads the value from a box setting of its own
  (`IExtensionHost.getBoxSetting()`, see [Box settings](#box-settings)). The kiosk session
  (`buzzerbox-kiosk-session`) comes with the box's image, not with an update bundle: a box from an older image keeps
  `SCREEN_MODE` in every mode.

What happens on the mode's pages is up to the extension, e.g. talking to a server of its own through the box's web
server.

### Modes of the box

`MODES` in `buzzerbox.txt` (see [box settings](box-settings.md)) says which modes a box runs: `buzzer` for the quiz with
its buzzers (`ModesHelper.QUIZ`), and extensions' IDs, separated by commas, e.g. `buzzer,games`. `ModesHelper` in
`shared/` reads it. The box applies it to `/etc/buzzerbox/box.conf`, which the server reads when it starts
(`startServer()`):

- The box starts in the first mode. Of the others, the master only offers those listed: the home page has a button only
  for them, and the server refuses `SET_ACTIVE_EXTENSION` for any other, the quiz too. `startServer()` resolves `MODES`
  before anything starts, against the build's extensions with `hasMode`: an entry that isn't a mode of the build (a
  typo, an extension without a mode, or one this build doesn't have) is left out with a warning, and if none is left,
  the box runs the quiz, with its buzzers. A mode whose extension then fails to start is left out too (logged as an
  error); the buzzers stay as `MODES` decided.
- Without the quiz, the wireless buzzers are off (no UDP socket, no looking for buzzers on USB), and so are the analog
  ones: `IExtensionHost.isModeEnabled(ModesHelper.QUIZ)` tells `serial-buzzers` to stay idle. An extension uses
  `isModeEnabled()` in the same way for what it only needs in some mode.
- The server sends the modes with `SET_ACTIVE_EXTENSION` (`modes`), which `GameService.getModes()` and
  `isQuizEnabled()` tell the client. Without the quiz, the master has no home page, so its guard also lets it open the
  box's settings (`/master/settings`), which then show the USB updates too; the toolbar's home icon leads back to the
  mode. Such a mode's pages should leave out their way back to the quiz and may link to the settings instead.
- Without `MODES` in `box.conf` (in dev, or on a box whose settings script is older than the key), the box runs every
  mode of the build, starting with the quiz, as before.

A service of an extension that runs outside the game server can read `MODES` from `/etc/buzzerbox/box.conf` too, e.g.
with `ExecCondition=` in its systemd unit, and stay off on a box without its mode. A build sets its default with
`box_modes` in the image's Ansible variables.

## Builds with other extensions

A build with other extensions takes this repository as it is and changes only what is meant for it: it puts its own
`client/src/app/extensions/extensions.ts` in place (or replaces it through `fileReplacements`, see [Client](#client)),
starts the server with its list (a `main.ts` of its own, see [Server](#server)), and adds its files to the update bundle.
`scripts/create-update-bundle.sh` takes two variables for that:

| Variable | What it does |
|---|---|
| `BUZZERBOX_EXTRA_PAYLOAD` | A folder whose files are added to the bundle's payload, i.e. to `releases/<version>` on the box. They may only add files, not replace any of the core's, and symbolic links are refused. |
| `BUZZERBOX_VERSION_SUFFIX` | Appended to `version.json`'s version, e.g. `+games.1.2`, so that the bundle (`buzzerbox-update-1.7.0+games.1.2.tar`) and its release have names of their own. Only letters, digits, `.`, `+` and `-`. |

The payload can hold, besides anything the extension needs at run time:

- **`nginx/<id>.conf`:** directives for nginx's server block of the box, e.g. a `location` that proxies to a server of
  the extension's own. The site (`install/.assets/configs/nginx/sites-available-default.conf`) includes
  `current/nginx/*.conf`, so the snippets switch with the release and a rollback takes them back too. The update
  helper checks the whole configuration with `nginx -t` before it reloads nginx, and rolls the update back if nginx
  refuses it. A bundle's post-install hook installs that site, so boxes set up before it get the include with their
  first such update. That update is still run by the box's old helper, which doesn't run `nginx -t`, so the hook checks
  nginx itself then: if nginx refuses the configuration, it puts the site from before back (without the include), so
  the box's pages stay reachable after the next boot, only without the extension's. A newer helper tells the hook
  (`BUZZERBOX_CHECKS_NGINX=1`) that it checks nginx and rolls the update back itself.
- **`hooks/post-install.d/<id>.sh`:** run as root by the core's `post-install.sh`, after its own steps, in the order of
  their names, with `INSTALL_DIR` and `PREVIOUS_VERSION` like it. That's where an extension installs or updates what
  lives outside the release, e.g. a service of its own. One that fails is logged and the others still run, and the
  update still counts as installed: the master's update card shows the names of the hooks that failed below it (the
  helper passes the hook a file for them, `BUZZERBOX_HOOK_REPORT`). Like the core's hook, its effects stay when the
  update is rolled back.

The image build (`provisioning/image/build.sh`) takes both variables too: the payload goes into the image's first
release, and the playbook then runs its `hooks/post-install.d/*.sh` once, with `INSTALL_DIR` and an empty
`PREVIOUS_VERSION`. In the image's chroot it also sets `BUZZERBOX_OFFLINE=1`, since systemd isn't running there: a
hook then enables its services and doesn't start or check them. A hook that fails stops the image build. `BUZZERBOX_IMAGE_NAME` names the image (default
`buzzerbox-<version>-<commit>`), since such a build's tree of this repository has changes of its own.

Versions are compared by Semantic Versioning, which ignores what follows a `+`: the master doesn't show
`1.7.0+games.1.3` as newer than an installed `1.7.0+games.1.2` (or `1.7.0`), though it still installs it. The
installed version the master shows is `version.json`'s, without the suffix.

## Plan

The analog buzzers are only on the BuzzerBox Classic, so they leave this repository in three steps:

1. The extension points, with `serial-buzzers` moved behind them, still built in (this state).
2. The build for the BuzzerBox Classic takes this repository as its core, with `serial-buzzers` as one of its
   extensions, its own update bundles and its own box image.
3. `serial-buzzers`, `ANALOG_BUZZERS` and its texts leave this repository, once the Classic boxes can install that
   build's updates.
