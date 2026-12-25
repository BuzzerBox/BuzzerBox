# Client end-to-end tests

Playwright runs the client and server together with virtual buzzers.

[All test areas](../../README.md) · [Running the tests](../../../../deploy/e2e/README.md)

## Test cases

| ID | Summary |
| --- | --- |
| [CE0001](CE0001.md) | A two-team quiz checks buzzer lockout, release after a wrong answer and the final winner. |
| [CE0002](CE0002.md) | The same browser can resume question two with its score intact and accept another buzz. |
| [CE0003](CE0003.md) | The master cannot grade while offline and can grade the pending buzz once after reconnecting. |
| [CE0004](CE0004.md) | An isolated screen catches up with the current question after reconnecting. |
| [CE0005](CE0005.md) | Reloading the master quickly leaves the screen free of interruption notices. |
| [CE0006](CE0006.md) | A newly joined screen shows the same waiting notice as an existing screen. |
| [CE0007](CE0007.md) | A different browser can take over an interrupted game and advance it. |
| [CE0008](CE0008.md) | A local outage takes precedence until the screen reconnects and learns that the master is still missing. |
| [CE0009](CE0009.md) | Closing the master after the final scores returns the screen to the lobby without an interruption notice. |
| [CE0010](CE0010.md) | The editor previews a design privately and two audience screens receive it through a quiz. |
| [CE0011](CE0011.md) | Resuming without a theme stick distinguishes copied and linked images. |
| [CE0012](CE0012.md) | A template can be exported, deleted, imported and edited before switching to built-in designs. |
| [CE0013](CE0013.md) | A 4K background supports all three quality modes and can pass through the proxy at original size. |
| [CE0014](CE0014.md) | A saved game retains its title and uses a replacement logo only when images are linked. |
| [CE0015](CE0015.md) | The server sends the selected design without teams and restores the previous lobby when setup is cancelled. |
| [CE0016](CE0016.md) | Saving a theme under a new name copies JPEG and WebP pictures between the box and USB. |
| [CE0017](CE0017.md) | Virtual teams join without stealing focus and normal scoring follows. |
| [CE0018](CE0018.md) | Continuing a scored game admits a new team with zero points. |
| [CE0019](CE0019.md) | Joining preserves theme edits and save name focus across a master reconnect. |
| [CE0020](CE0020.md) | Cancelling a missing media prompt opens a fresh registration phase. |
| [CE0021](CE0021.md) | A legacy quiz lets the same team buzz again immediately after a wrong answer. |
| [CE0022](CE0022.md) | The scoring editor preserves the lockout choice across JSON export and import. |
| [CE0023](CE0023.md) | An excluded team cannot beat the next eligible team to the buzzer. |
| [CE0024](CE0024.md) | The last wrong answer keeps the current question locked until the master advances. |
| [CE0025](CE0025.md) | Individual unlock leaves the other team excluded and keeps both deductions. |
| [CE0026](CE0026.md) | Unlocking everyone restores both teams on the current question without changing points. |
| [CE0027](CE0027.md) | Forward and backward navigation both reset the current exclusions. |
| [CE0028](CE0028.md) | A correct partial answer lets its team retry while earlier exclusions remain. |
| [CE0029](CE0029.md) | Partial and complete exclusions survive client reloads and resuming a saved game. |
| [CE0030](CE0030.md) | Individual and collective unlock both preserve deferred grading for the current team. |
| [CE0031](CE0031.md) | The host confirms a round change and opens buzzing separately while scores carry over. |
| [CE0032](CE0032.md) | Reload and saved resume both restore the intermission. |
| [CE0033](CE0033.md) | Incomplete reserve questions stay in the editor and out of play and media checks. |
| [CE0034](CE0034.md) | The board editor saves unfinished pools and links directly to the missing solution. |
| [CE0035](CE0035.md) | Copying, moving and removing a category preserve every pool question. |
| [CE0036](CE0036.md) | Changing a populated round mode twice keeps a single copy of each question. |
| [CE0037](CE0037.md) | The version selector keeps an unplayed classic version available beside a mixed draft. |
| [CE0038](CE0038.md) | A previously saved classic game can resume beside a newer Jeopardy draft. |
| [CE0039](CE0039.md) | Transferring a board preserves pools and reports missing image and slideshow paths. |
| [CE0040](CE0040.md) | A confirmed tile awards its full value and passes selection to the winning team. |
| [CE0041](CE0041.md) | A saved game retains its draw, lockouts, pending grade and optional solution across reloads. |
| [CE0042](CE0042.md) | When both teams are excluded the host can unlock them and close without a winner. |
| [CE0043](CE0043.md) | A repeat attempt can earn one full award for a complete multiple-choice answer. |
| [CE0044](CE0044.md) | Transitions through a board preserve points and restore classic deductions. |
| [CE0045](CE0045.md) | Large boards share the same page across both axes and a screen reload. |
| [CE0046](CE0046.md) | Manual score corrections on the last tile reach the final podium. |
| [CE0047](CE0047.md) | The media check reports all missing files in a pool before the draw. |
| [CE0048](CE0048.md) | An image question follows host visibility controls while the board displays a custom logo. |
