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
| `versions/<n>.json` | One version of the rounds. Saving from the latest unplayed draft normally updates it in place. If that would make a playable draft unplayable, the server creates a new version. Started versions remain immutable. A version with a saved game cannot be deleted. |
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
  "mediaDefaults": {
    "image": {
      "mediaState": 1,
      "questionState": 1,
      "answerState": 0
    }
  },
  "scoring": {
    "doubleAnswer": "none",
    "wrongAnswer": "none"
  },
  "rounds": [
    {
      "id": "r1",
      "mode": "classic",
      "name": "Space",
      "unassignedQuestions": [],
      "questions": [
        {
          "id": "q1",
          "text": "Which planet is this?",
          "points": 2,
          "notes": "Only the master sees this",
          "show": true,
          "answers": [
            {
              "text": "Mars",
              "isCorrect": true
            },
            {
              "text": "Venus",
              "isCorrect": false
            }
          ],
          "mediaDetails": {
            "fileSrc": "Space/mars.jpg"
          }
        }
      ]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `version` | Its number, set by the server when it stores it. |
| `savedAt` | ISO date, from the server's `ClockService` (the master's clock, since the box has none). |
| `playedAt` | Optional ISO date of the first start. An active game or an existing state also protects its version. |
| `rounds` | Ordered rounds with a unique ID, a name, a mode and a per-round `unassignedQuestions` list. |
| `questions[].id` | Stable identity within this version. Moves retain it and copies receive a fresh ID. |
| `questions[].text`, `answers[]` | Choice questions need two to four filled options with at least one correct. |
| `questions[].solution` | Private solution required to complete an open pool question. Choice questions use the marked answers. |
| `questions[].points` | What a correct answer is worth. Missing means 1. |
| `questions[].notes` | Notes for the host, like presenter notes. They are never sent to the screens. |
| `questions[].show` | Whether to use answer options. Hidden options can be kept for later edits. |
| `questions[].mediaDetails.fileSrc` | The medium, relative to `media/`. For a slideshow, the folder its images come from. |
| `questions[].mediaDetails.slides` | Only for a slideshow: its images, in the order they are shown. The editor starts with all of the folder's images sorted by name; there, the order can be changed and images can be left out (at least two stay). |
| `questions[].initialConfig` | How this question starts (`IMediaQuestionState`, see below), overriding `mediaDefaults`. |
| `mediaDefaults` | How media questions start, by media kind: `image`, `playable` (video and audio) or `slideshow`. |
| `scoring.doubleAnswer` | `none` (no "double" grade), `plusOne` (points + 1) or `double` (twice the points). |
| `scoring.wrongAnswer` | `questionPoints` (minus the question's points), `one` (minus 1) or `none`. |
| `scoring.lockAfterWrongAnswer` | Boolean. With `true`, a wrong grade excludes that team for the current question. Missing or `false` allows another try. |

New games start with `{"doubleAnswer": "none", "wrongAnswer": "none", "lockAfterWrongAnswer": false}`.
`ScoringHelper.complete` fills missing settings independently with the legacy defaults `double`,
`questionPoints` and `false`. A version with unknown scoring settings is refused.

`IMediaQuestionState` uses the numeric enums of `shared/enums/`:

| Field | Values |
|---|---|
| `mediaState` | `EMediaStates`: 0 no media, 1 hidden, 2 playing, 3 paused, 4 reset, 5 finished |
| `questionState`, `answerState` | `EQuestionAnswerStates`: 0 hidden, 1 shown, 2 wait for the medium to end (only video, audio and slideshows) |
| `fullscreen` | Whether the medium fills the screen |
| `slideIndex` | Slideshows only: the image shown, from 0 |

### Editing and playing rounds

A classic round plays its assigned `questions` in order. Each classic round needs at least one complete
assigned question to start. Reserves have an optional `origin` for the editor. They travel with the game,
including media references, but never enter gameplay or the pre-game media check.

A Jeopardy round stores one pool per category and level. The editor starts with five categories and
five values from 100 to 500. The following example is a smaller valid draft.

```json
{
  "id": "r2", "name": "Knowledge", "mode": "jeopardy", "unassignedQuestions": [],
  "categories": [{"id": "c1", "name": "History"}],
  "levels": [{"id": "l1", "value": 300}],
  "tiles": [{
    "id": "t1", "categoryId": "c1", "levelId": "l1",
    "questions": [{"id": "q2", "text": "In what year did the Berlin Wall fall?",
                   "solution": "1989", "show": false, "answers": []}]
  }]
}
```

Categories have distinct non-empty names. Every positive integer value appears once. Array order sets
the layout and each pair of IDs must have exactly one tile. IDs across rounds, categories, levels, tiles
and questions must be unique within the definition. Empty pools and unfinished pool questions are
allowed in drafts. Play requires a complete question in every cell and no invalid pool entries.
Open questions need a solution. Choice questions need two to four nonempty choices including
at least one correct answer. The level determines scoring for all candidates in that cell.
Saving such a draft leaves earlier playable versions selectable. Further edits can update the same draft.

## State: `IGameInstanceState`

```json
{
  "formatVersion": 5,
  "kind": "state",
  "gameVersion": 2,
  "createdAt": "2026-11-14T19:10:00.000Z",
  "updatedAt": "2026-11-14T20:41:27.000Z",
  "finished": false,
  "teams": [
    {
      "teamId": "…",
      "name": "Blau",
      "points": 7,
      "buzzerId": "udp:AA:BB:CC:DD:EE:01",
      "buzzerIndex": 10,
      "color": "#1e88e5"
    }
  ],
  "gameState": {
    "markedTeamIds": [],
    "loggedAnswers": [],
    "activatedAnswers": [],
    "setBuzzerLock": false,
    "mediaQuestionState": {
      "mediaState": 0,
      "questionState": 1,
      "answerState": 0
    },
    "mediaVolume": {
      "volume": 1,
      "muted": false
    },
    "themeId": "studio",
    "scoring": {
      "doubleAnswer": "none",
      "wrongAnswer": "none"
    },
    "gameName": "Pub quiz",
    "phase": "question",
    "currentRoundId": "r1",
    "navigationRevision": 1,
    "roundProgress": [
      {
        "roundId": "r1",
        "mode": "classic",
        "currentQuestionId": "q1",
        "completed": false
      }
    ]
  }
}
```

- `teams[].buzzerId` is `udp:<MAC>` for a wireless buzzer. The IDs of the box's own buzzers are generated anew on
  every server start, so a continued state finds those teams by `buzzerIndex`, their position in `config.json`'s
  `buzzers`, and the wireless ones by their ID.
- `teams[].color` is the case color of the team's wireless buzzer, if it has one.
- `phase` is `welcome` before the first round, `question` while playing or `intermission` before
  a later round. Only the question phase accepts buzzes. `currentRoundId` selects the round.
- `roundProgress` follows the round order. Earlier rounds are complete at their last classic question or after every tile is used.
  The current question ID is null before a round starts. Future rounds have no selected question.
  `navigationRevision` advances on accepted navigation so delayed commands cannot affect a later visit.
  The UI derives the local index and welcome flag on load.
- `gameState.lockedOutTeamIds` lists the teams excluded for this question. Older saves have none.
  Remap their IDs like the marked teams when continuing. The server assigns a fresh `lockoutRevision`
  on setup.

### Board state in format 5

A game with a board stores a boolean `oneTryPerTile` under `gameState`. Each board entry in
`roundProgress` contains the round ID, completion flag and these fields.

| Field | Meaning |
| --- | --- |
| `drawByTile` | Map from every tile ID to one question ID from that exact pool, including future rounds. |
| `usedTileIds` | Distinct spent tiles, including the closed tile while its result is visible. |
| `activeTileId` and `currentQuestionId` | Null on the board, otherwise the chosen tile and its drawn question. |
| `stage` | `board`, `reading`, `open`, `buzzed` or `closed`. |
| `attempt` | Counter incremented for each accepted buzz. |
| `pickingTeamId` and `winnerId` | Current picker and optional winner of the displayed tile. |
| `solutionRevealed` | Whether the host disclosed the answer after closing the tile. |
| `boardPage` | Zero-based page of up to six categories and five rows. Pages run across, then down. |

An invalid mapping or inconsistent active tile makes the state invalid. Loading never draws
replacement questions. Classic states need none of the new fields.

## Screen designs

States may include `gameState.customTheme`. A missing field keeps the built-in appearance given
by `themeId`. A design uses Studio or Daylight as its base and stores
only selected color overrides. Title, font, corner placement and per-image quality are optional settings.

A template lives in `<boxPath>/themes/<id>/` or `<stick>/buzzerbox-themes/<id>/`. The ID is independent
of its display name. Its `theme.json` contains `version: 1`, `design` and `images`. The image slots
`logo` and `background` contain SHA-256 filenames ending in `.png`, `.jpeg` or `.webp`.
The server publishes the manifest after writing the pictures. A `.buzzerbox-theme.tar.gz` file contains
this manifest and the referenced images at its root. Import gives the template a fresh ID.

- **Save images with the game** is on by default. Pictures are copied into the game's reserved
  `media/buzzerbox-theme-images/` folder. Copies and game archives include them. A JSON-only bundle
  does not carry the images.
- **Linked images** keep `source.locationId` and `source.id` on the snapshot. Resuming resolves the
  current pictures for those slots from the same template, keeping the title, colors and other design
  values saved with the game. Keep the stick mounted under the same name when using this mode.
- Both modes keep paths independent of the host name. A missing image is reported before setup.
  If the host continues with a missing picture, the waiting screen can use the BuzzerBox logo and the
  game can use its base colors without the missing picture.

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

- `GameFileHelper.toBundle` accepts single-file savegames 2 and 3. Both become version 1 of a
  game, with a state only if progress exists. Version 2 discards `mediaState` and fills in default
  media state and volume. `CURRENT_SAVEGAME_VERSION` stays at 3 for this legacy reader.
- Format 4 stores questions in one flat array. The shared `Rounds` helper maps them to a classic
  round called `Quiz` with ID `legacy-r1` and IDs `legacy-r1-q1`, `legacy-r1-q2` and so on.
  A saved zero-based index resolves by position even for identical question texts. An index past
  the end produces a warning and resumes at the last question. The old welcome flag takes precedence.
- Format 5 is the current write format. The same normalizer checks stored versions, bundles and
  archive contents. Reading old files leaves them untouched. A new state can reference an old
  version using its deterministic IDs. Invalid references and unknown modes or formats fail validation.

Update the client and server together. The storage and navigation protocols now carry round IDs.
