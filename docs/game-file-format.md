# Game file format

How games are stored on a box and on USB sticks, and what the files that hosts download and import look like. The
types are in `shared/interfaces/IGameDefinition.ts`; the server's side is `server/services/storage.service.ts`, the
REST API over it is listed in `shared/helper/storage-api.helper.ts`.

## A game is a folder

```
games/<game>/                      on the box: <storage.boxPath>/games (default /var/lib/buzzerbox/storage/games)
  versions/1.json, 2.json, …       on a USB stick: <stick>/buzzerbox-games/<game>/
  versions/numbering.json
  states/<state>.json
  media/…
```

The folder name is the game's name. Names (of games, states, media files and folders) must not be empty, start with
`.`, be longer than 200 characters, or contain `\ / : * ? " < > | # %` or control characters, since FAT sticks and
URLs don't allow them (`StorageApiHelper.isValidName`).

| Part | What it is |
|---|---|
| `versions/<n>.json` | One version of the rounds and their questions (`IGameDefinition`). Saving in the editor adds a new version if anything changed, and **a version is never changed afterwards**. A version that a state plays can't be deleted. |
| `versions/numbering.json` | `{"highestVersion": n}`: the highest number ever given, so a deleted version's number isn't given again to other questions. |
| `states/<state>.json` | One time the game is played (`IGameInstanceState`): teams, points and progress, pinned to the version it was started with. The server writes it while the game runs (see autosave in the [architecture](architecture.md#games-and-storage)). |
| `media/` | The game's images, videos and audio. Questions refer to them by paths **relative to this folder**, with `/` between folders, so the whole folder can be copied between the box and a stick. Media that a version shows can't be deleted, renamed or moved. |

Every JSON file is written atomically (a temporary file, then a rename) and is at most 20 MB.

## Version: `IGameDefinition`

```json
{
  "formatVersion": 5,
  "kind": "game",
  "version": 2,
  "savedAt": "2026-11-14T19:03:11.000Z",
  "rounds": [
    {
      "id": "0b6f…",
      "mode": "classic",
      "name": "Space",
      "questions": [
        {
          "id": "5c1e…",
          "text": "Which planet is this?",
          "points": 2,
          "notes": "Only the master sees this",
          "show": true,
          "answers": [
            {"text": "Mars", "isCorrect": true},
            {"text": "Venus", "isCorrect": false}
          ],
          "mediaDetails": {"fileSrc": "Space/mars.jpg"}
        }
      ]
    }
  ],
  "mediaDefaults": {
    "image": {"mediaState": 1, "questionState": 1, "answerState": 0}
  },
  "scoring": {"doubleAnswer": "none", "wrongAnswer": "none"}
}
```

| Field | Meaning |
|---|---|
| `version` | Its number, set by the server when it stores it. |
| `savedAt` | ISO date, from the server's `ClockService` (the master's clock, since the box has none). |
| `rounds[]` | Played one after the other, each by the rules of its `mode` (`shared/rules/`, `RoundRulesHelper`): `classic` (its `questions` one after the other, and every team may buzz) `jeopardy` (a board, see below) or `final` (one question with wagers, see below). A version with a mode this version of the BuzzerBox doesn't know is refused (`GameFormatHelper.checkRounds`). |
| `rounds[].id`, `questions[].id` | Stay the same when a round or question is changed or moved in a later version, so states remember their progress by them. Missing or repeated IDs are filled in when a version is read, the same way each time. |
| `rounds[].name` | Shown to the master and on the screens in games of several rounds. Empty means "Round <number>" in the master's language. |
| `rounds[].values[]`, `categories[]` | Only for `jeopardy`: the rows of the board from the top, and its columns, each with a `name` and one question in `questions` for each value (`questions[i]` is worth `values[i]`, whatever its own `points` say). A correct answer is worth the tile's value; a double or wrong one counts as the game's `scoring` says. |
| `rounds[].dailyDoubleQuestionIds[]` | Only for `jeopardy`, optional: the tiles that are a Daily Double, by their questions' IDs. Only the team that picked one answers it, for a wager of up to its points (or the board's highest value, if that is more), which it wins or loses. |
| `rounds[].category`, `question` | Only for `final`: the category, which the teams see first, and the one question. Every team wagers up to its points, writes its answer down and wins or loses its wager. |
| `rounds[].questions[].text`, `answers[]` | The question and its answers; any number of answers may be correct. |
| `rounds[].questions[].points` | What a correct answer is worth. Missing means 1. |
| `rounds[].questions[].notes` | Notes for the host, like presenter notes. They are never sent to the screens. |
| `rounds[].questions[].show` | Kept for old files; the client sets it. |
| `rounds[].questions[].mediaDetails.fileSrc` | The medium, relative to `media/`. For a slideshow, the folder its images come from. |
| `rounds[].questions[].mediaDetails.slides` | Only for a slideshow: its images, in order. |
| `rounds[].questions[].initialConfig` | How this question starts (`IMediaQuestionState`, see below), overriding `mediaDefaults`. |
| `mediaDefaults` | How media questions start, by media kind: `image`, `playable` (video and audio) or `slideshow`. |
| `scoring.doubleAnswer` | `none` (no "double" grade), `plusOne` (points + 1) or `double` (twice the points). |
| `scoring.wrongAnswer` | `questionPoints` (minus the question's points), `one` (minus 1) or `none`. |

A game created in the editor starts with `{"doubleAnswer": "none", "wrongAnswer": "none"}`. A missing `scoring` or a
missing setting means the scoring from before it could be chosen: `double` and `questionPoints`
(`ScoringHelper.complete`). A version with unknown scoring settings is refused.

`IMediaQuestionState` uses the numeric enums of `shared/enums/`:

| Field | Values |
|---|---|
| `mediaState` | `EMediaStates`: 0 no media, 1 hidden, 2 playing, 3 paused, 4 reset, 5 finished |
| `questionState`, `answerState` | `EQuestionAnswerStates`: 0 hidden, 1 shown, 2 wait for the medium to end (only video, audio and slideshows) |
| `fullscreen` | Whether the medium fills the screen |
| `slideIndex` | Slideshows only: the image shown, from 0 |

## State: `IGameInstanceState`

```json
{
  "formatVersion": 4,
  "kind": "state",
  "gameVersion": 2,
  "createdAt": "2026-11-14T19:10:00.000Z",
  "updatedAt": "2026-11-14T20:41:27.000Z",
  "finished": false,
  "teams": [
    {"teamId": "…", "name": "Blau", "points": 7, "buzzerId": "udp:AA:BB:CC:DD:EE:01", "buzzerIndex": 10, "color": "#1e88e5"}
  ],
  "gameState": {
    "currentRoundId": "0b6f…",
    "roundProgress": {"0b6f…": {"currentQuestionId": "5c1e…"}},
    "markedTeamIds": [],
    "loggedAnswers": [],
    "activatedAnswers": [],
    "setBuzzerLock": false,
    "mediaQuestionState": {"mediaState": 0, "questionState": 1, "answerState": 0},
    "mediaVolume": {"volume": 1, "muted": false},
    "themeId": "studio",
    "scoring": {"doubleAnswer": "none", "wrongAnswer": "none"},
    "welcome": false,
    "gameName": "Pub quiz"
  }
}
```

- `teams[].buzzerId` is `udp:<MAC>` for a wireless buzzer. The IDs of the box's own buzzers are generated anew on
  every server start, so a continued state finds those teams by `buzzerIndex`, their position in `config.json`'s
  `buzzers`, and the wireless ones by their ID.
- `teams[].color` is the case color of the team's wireless buzzer, if it has one.
- `gameState.roundProgress` holds how far each round got, by round ID, so going back to a round continues it. For a
  classic round it is the ID of its current question (`currentQuestionId`); for a Jeopardy round the IDs of the closed
  tiles' questions (`playedQuestionIds`), the open tile (`openQuestionId`, null while the board is shown) and the team
  that picks next (`pickingTeamId`, null until the master chose one), and for the tile opened last
  (`attemptQuestionId`, until it is closed for good) the wager on it if it is a Daily Double (`wagers`, by team ID) and
  the teams that answered it wrong (`lockedOutTeamIds`), so going back to the board and opening it again goes on where
  it was. For a final: whether the question is shown yet (`questionShown`), the `wagers` and how the master graded each
  team (`gradeResults`, by team ID, `EGradeResults`).
- `gameState.playOptions` is chosen when a game with a Jeopardy round is started: `oneTryPerTile` (a team that answered
  a tile wrong can't buzz on it again; missing means on). The team that picks the first tile, if the master chose one,
  starts as the rounds' `pickingTeamId`. Wagers count as they are, whatever the game's `scoring` says. What doesn't fit the version (an unknown round or question) starts
  over, see `IRoundRules.completeProgress`.
- `gameState` is `IGameState` (`shared/interfaces/IGameState.ts`), the same object the server sends to screens. Fields
  that are missing in older states mean: `activatedAnswers` none, `themeId` the default theme, `scoring` the old
  scoring, `welcome` no welcome screen.

## Files on a device

Hosts can take games off the box in two ways, both under *Manage games*:

| File | Content | Made by |
|---|---|---|
| `<game>.buzzerbox.tar.gz` | The whole folder: `versions/`, `states/` and `media/` | The server (`createGameArchive`); the browser downloads it with a one-time ticket, since a download can't send the token header |
| `<game>.json` | An `IGameBundle`: one version, optionally one state, **no media** | The client (`GameFileHelper.makeBundle`) |

```json
{"formatVersion": 5, "kind": "bundle", "gameName": "Pub quiz", "game": { "…an IGameDefinition…": "" },
 "state": { "…an IGameInstanceState, optional…": "" }, "stateName": "Spiel 2026-11-14 19.10"}
```

**Importing an archive** takes only what belongs in a game: `versions/<n>.json`, `numbering.json`, `states/*.json` and
files with a media extension below `media/`. Everything else is skipped and reported (`skippedEntries`). Every version
and state is read before the game is created, so a broken archive doesn't leave a broken game.

**Importing a bundle** creates a game whose only version is 1. Media paths in it may be relative (from a bundle) or
URLs of media on the box (from old savegames); media that are found on the box or a plugged-in stick are copied into
the new game, the others are reported as missing (`missingMedia`), and their paths are kept, so uploading a file of
the same name later fixes them.

## Format versions and migrations

| Version | What it is |
|---|---|
| savegame 0–3 (`CURRENT_SAVEGAME_VERSION` = 3) | Before games were stored on the box: one file `{version, teams, question, gameState}`, downloaded from the master. Its media were URLs on a stick. |
| format 4 | Versions, states and bundles, each with `formatVersion` and `kind`; a version had one list of `questions` without IDs, and a state's `gameState` had `currentQuestionNumber`. |
| format 5 (`CURRENT_GAME_FORMAT_VERSION`) | As described above: rounds with modes, and IDs for rounds and questions. |

Changes from savegame 2 to 3: `mediaState` (`EVideoStates`) was replaced by `mediaQuestionState`, and `mediaVolume`,
question `notes` and slideshows were added.

`GameFileHelper.toBundle` (`client/src/app/helper/game-file.helper.ts`) turns a file from a device into a bundle:

- A file with `kind: "bundle"` is taken as it is, migrated to format 5 (see below).
- A savegame with `version` 2 or 3 becomes a bundle with version 1 of the game. If it has a `gameState`, it also
  gets a state (version 2's `mediaState` is dropped, and the media state and volume get their defaults). A savegame
  that was never played becomes a game without a state.
- Anything else is refused.

Versions, states and bundles of format 4 are migrated each time they are loaded or imported
(`GameFormatHelper.migrateDefinition`/`migrateState`): the questions become one classic round with the ID `round-1`
and no name, the questions get the IDs `question-1`, `question-2`, … (so they are the same each time), and
`currentQuestionNumber` becomes the progress of that round. **The files themselves are never rewritten.** A version
saved again in the editor is written in format 5.

Apart from that, files are **not migrated**: new fields are added as optional, and the code treats a missing field as
"the behavior from before" (see `scoring`, `themeId`, `welcome`, `points`). Keep it that way. If a change can't be
expressed like this, raise `CURRENT_GAME_FORMAT_VERSION` and convert older files where they are read, as
`GameFormatHelper` does for format 4.
