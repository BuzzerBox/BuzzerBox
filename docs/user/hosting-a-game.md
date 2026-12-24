# Hosting a game

## Game master and screens

Every device that opens the BuzzerBox chooses a role on its first page:

- **Game master** (*Spielleitung*): your phone, tablet or laptop. It starts and runs the game, grades answers and
  manages the games. **Only one device can be the game master at a time.**
- **Screen** (*Anzeige*): what everyone sees: the questions, images, videos and the scores. The TV on the box's HDMI
  port is a screen by itself. There can be any number of further screens, for example a projector on a laptop:
  open the BuzzerBox in a browser window there, choose *Screen* and press F11 for full screen.

A laptop can be the game master and a screen at the same time: use one browser window for each.

**When another device wants to be the game master**, it is told that one is connected already, and can **take
control** (*Steuerung übernehmen*). A running game then carries on there with the current scores, and the first device
is told it no longer controls the box. This is how you hand over to a second host, or carry on from another device
when yours ran out of battery. If your own device only lost the WiFi or was reloaded, it carries on by itself after a
few seconds; you don't need to take control.

**If the connection drops during play**, the affected device shows **Connection to the BuzzerBox lost** three
seconds after it detects the loss. On the game master's device, controls lock immediately, even while grading.
Connected screens show **Game paused** and **Waiting for the game master …** if the box has been waiting for the
master for three seconds. If only one screen disconnects, everyone else can carry on.

Leave the page open. It reconnects automatically and shows the current question and scores. If you closed the
game master's tab, open **Game master** again in the same browser. The notices disappear on their own.

**Master PIN.** At a party, anyone on the box's WiFi could take control like that. To prevent it, give the box a
master PIN of 4 to 8 digits ([*Master PIN* in the box's settings](box-settings-and-updates.md#the-boxs-settings),
`MASTER_PIN` in `buzzerbox.txt`). A device then has to enter it before it becomes the game master or takes control: it
shows **Enter the master PIN** (*Master-PIN eingeben*). Each device only enters it once: it gets back in by itself after
losing the WiFi or reloading, until another device takes control or the box restarts. The box's own touch display
never needs it. After 5 wrong PINs, that device has to wait at least a minute before it can try again. Screens need no PIN.

**Log out** (*Abmelden*, in the toolbar on every page but the play page) gives up being the game master on this device.

## Starting a game

The game master's home page has three entries:

| Entry | What it does |
|---|---|
| **New game** (*Neues Spiel*) | Starts a stored game from the first question. |
| **Continue game** (*Spiel fortsetzen*) | Carries on with a savegame where it left off, with its teams and points. |
| **Manage games** (*Spiele verwalten*) | Creates, edits, imports and downloads games, see [creating games](creating-games.md). |

![The game master's home page](images/master-home.png)

Games can be stored on the BuzzerBox itself or on a USB stick plugged into it; the storage location is chosen at the
top of each list.

After choosing a game, you prepare it:

1. **Name of the savegame.** The game is saved under this name while you play. It starts with the date and time.
2. **Buzzers.** A game is played either with the box's **analog buzzers** (the wired ones) or with the **digital
   buzzers** (the wireless ones), not with both. New games start with no teams selected. Ask each team to press its
   buzzer or tick its row yourself. The row lights up and you can type the name directly. Enter leaves a valid name.
   Later presses leave your typing alone, including the savegame name. If you untick a team, only you can tick it
   again. Switching back to a buzzer type restores its list. When continuing a game, saved teams keep their points
   and newcomers start at zero. Registration closes when you click **Start game** or **Continue game**. If you cancel
   the media warning, ask anyone who pressed during the warning to press again. A team on a
   wireless buzzer with a case color is named after it, like "Blue". At least two teams have to play, and each needs a
   name of its own: while two have the same one, both are marked with "Another team already has this name" (*Ein
   anderes Team hat schon diesen Namen*) and the game can't start. A wireless buzzer that is switched off or asleep is
   marked as not connected, and one with an almost empty battery with a battery icon. The screen shows the teams as
   soon as you type them, in their colors, so the players can check their names before the game starts. In the show
   themes, the team whose name you are editing is highlighted.
3. **Look of the screen** (*Aussehen der Anzeige*):
   - **Studio**: dark like a TV studio, with team colors, effects and a podium at the end.
   - **Daylight** (*Tageslicht*): the same, but light, for bright rooms and projectors.
   - **Classic** (*Klassisch*): the plain look of earlier versions.
4. If media are missing in the game (for example since they were on a USB stick that isn't plugged in), the page lists
   them. Those questions show nothing then.
5. **Start game** (*Spiel starten*), or **Continue game** for a savegame.

![Preparing a game: savegame, teams on wireless buzzers, and the look of the screen](images/prepare.png)

A new game starts with a **welcome screen** with the game's name, and the buzzers are locked. **Start game** on the play
page shows the first question and releases the buzzers.

## The play page

The play page shows the current question with its answers, the teams with their points, and a big button in the
middle for the buzzers.

![The play page of the game master](images/play-question.png)

### Jeopardy

During setup, review missing media for every pool and decide whether to allow retries.
**One attempt per team and tile** is on by default and stays with the saved game.

1. Choose the first team on each board. The team names a category and value out loud.
   Use the arrows to change pages on all screens for boards over six columns or five rows.
2. Select a tile. Only you see the selection until you press **Open question**.
   Read the prompt or play the media. Press **Open buzzers** when everyone can answer.
   Early presses have no effect.
3. Grade the first eligible team's entire answer once, even with multiple correct choices.
   A correct answer adds the tile value and gives that team the next choice. A wrong answer
   deducts the same value, even below zero. Other eligible teams can buzz immediately.
4. Release an accidental buzz without scoring. The physical release button does the same.
   Unlock a team or all teams to let them try again. Deductions remain.
5. If nobody solves it, use **Close without a winner**. The previous picker keeps the choice.
   Optionally press **Show solution**, then **Back to board**. Correct points on the team
   cards or change the picker on the board. A spent tile stays empty.
6. After the last tile, confirm the next round or end the game.

A screen reload leaves play unchanged. When the master reconnects or loads a saved game,
a pending buzz is ready for grading. If the buzzers were open, release them again.

### When a team buzzes in a classic round

1. The first team to press its buzzer is **marked**, and all buzzers are **locked**. The screen shows the team's name,
   and its buzzer lights up.

   ![The screen when a team buzzed](images/screen-buzz.jpg)

2. A window opens on the game master: **How was the answer?** If the question has answer options, you can first tap the
   answer the team gave, so it lights up green or red on the screen.
3. Grade it:
   - **Correct** (*Richtig*): the team gets the question's points, and the correct answers are shown. The buzzers stay
     locked until the next question.
   - **Wrong** (*Falsch*) applies the configured deduction, if any. Any eligible team can then buzz.
   - **Double** (*Doppelt*) or **Bonus**, if the game allows it: twice the points, or the points plus one.
   - **Grade later** (*Später bewerten*): closes the window. The buzzers stay locked, and the big button **Grade**
     (*Bewerten*) opens it again.
   - **Release without grading** (*Ohne Wertung freigeben*) awards no points. Eligible teams can buzz again.

![Grading the answer: the team's answer is chosen, and "Correct" awards the point](images/grade-dialog.png)

**One try per team.** By default even a team that answered incorrectly may try again. If you enabled
lockouts under [Scoring](creating-games.md), **Wrong** excludes that team for the rest of the question.
Its card shows a lock and **Locked out** on the master and screen. Choose **Unlock** on its card or
**Unlock all** above the question controls. Correct any point deduction separately. If another team is
answering, it keeps its turn even after **Grade later**. Releasing a buzz never clears team lockouts.

If every team is out, you can reveal the answer, unlock teams or change questions. The game waits
for you. Going forward or back clears exclusions. Reloading or resuming the game keeps them.
On older boxes an excluded wired buzzer may flash briefly. Its press does not count.

**Questions with several correct answers** (more than one answer option ticked as correct) go on after a correct
answer, until all correct answers are found:

- Tap the answer the team gave, then **Correct**: the team gets its points, only that answer lights up, and the
  buzzers reopen for eligible teams, including the team that just answered. The screen says *There are more correct answers
  to find*, without how many; you see how many have been found, for example *2 of 4 answers found*. Once the last one is found, the buzzers stay locked as after any correct answer.
- **Correct** without tapping an answer: the team gets its points and the screen shows that the answer was correct,
  but none of the answers lights up. The buzzers stay locked and the question ends.

After **Correct**, the screen shows the correct answer and the new score:

![The screen after a correct answer](images/screen-correct.jpg)

The big button in the middle also **releases the buzzers** (*Buzzer freigeben*) without grading. Before
the answer is graded, it asks first, since the team's answer would go without points. After **Correct** it says that
the team's answer counted and releases without asking. The team keeps its points and eligible teams may buzz again. On a
box with wired buzzers, its release button does the same.

**Points by hand.** Each team has buttons to add or deduct a point, and to award the points of the current question,
for example for a question answered without buzzers.

**How each wireless buzzer is connected.** A small symbol in the corner of each team on a wireless buzzer shows how its
buzzer reaches the box right now: **USB** while it is plugged into the box and [plays over USB](wireless-buzzers.md#playing-over-usb),
**WiFi** otherwise, and a red crossed-out WiFi symbol while it is offline. Then wake it with its button, see
[When a buzzer is offline](wireless-buzzers.md#when-a-buzzer-is-offline).

### Questions and answers on the screen

- **Previous question** and **Next question** move within a round. Confirm **Next round** to
  leave the current round permanently. The next round name and scores appear on both displays.
  Teams keep their points. Buzzers stay locked, including after a saved resume, until you press
  **Start round** to open the first classic question or the board. **End game** appears after the final round.
- The question and its answers can be shown or hidden on the screen. Tap them to show them. A question may start with
  them hidden, or show them only after its video, audio or slideshow, depending on how the game was made.
- The question and its answers are in one box, **Question & answers** (*Frage & Antworten*).
- **Notes**, if the question has any, are only for you; the screen never shows them.
- **Next question 4/12** (*Nächste Frage 4/12*), the last box after the notes, previews the next question. It starts
  folded into one line with the question's text; tap it to open it, with the answers (the correct ones ticked) and a
  small picture of its media. Only you see it, and it remembers on this device whether it is open. On the welcome
  screen it shows the first question, and after the last question it is gone.

![A question with its answers on the screen](images/screen-question2.jpg)

### Media

A question with an image, video, audio or slideshow has its media controls on the game master, in a second row of the
**Controls** box (*Steuerung*), below the buttons that show or hide the question, the answers and the media on the
screen:

- **Play** and **Pause**, and **Restart** (*Von vorne*) for video and audio. The media play on every screen at the
  same time.
- **Previous image**, **Show image** and **Next image** for a slideshow, and **Finish** after the last one.
- **Full screen** (*Vollbild*) shows the medium over the whole screen.
- **Sound**: the volume on all screens, and mute. It stays the same for the whole game.

If a screen shows *Click to turn the sound on*, the browser of that screen blocked the sound: click once into that
screen's window. The TV on the box never needs that.

## During the game: the ⋮ menu

The toolbar of the play page shows when the game was last saved (the cloud icon), and has a menu ⋮ with:

| Entry | What it does |
|---|---|
| **Edit teams** (*Teams bearbeiten*) | Rename teams, or add and remove them during the game. A removed team loses its points. Like at the start, two teams can't have the same name. |
| **Language** | German or English, for the game master and all screens. |
| **End game** (*Spiel beenden*) | Ends the game and shows the final score with the winners. |
| **Pause game** (*Spiel pausieren*) | Goes back to the home page and keeps the savegame, to carry on later with **Continue game**. |
| **Discard game** (*Spiel verwerfen*) | Goes back to the home page and **deletes the savegame**, even if it was played before. |

Each asks for confirmation first.

![The menu of the play page, next to a question with notes](images/play-menu.png)

## Saving

The BuzzerBox **saves the game automatically** about a second after each change: the teams, the points, the current
question and what is shown. You never need to save by hand. The cloud icon in the toolbar tells you when it was saved
last, and where. If the savegame is on a USB stick that is pulled out, it says that saving failed and keeps trying;
plug the stick back in.

This means:

- If your device reloads, runs out of battery or loses the WiFi, open the game master again, and the game is still
  there.
- If the box loses power, the game can be continued with **Continue game** after it starts again. At most the last
  second is lost.
- An ended game stays in the list of savegames, marked as ended.

## After the game

**End game** shows the final score on the screens. **To the home page** starts the next game. **Reset server**
(*Server zurücksetzen*, on the home page) makes all devices start over, for example when something got stuck.

![The final score in the Studio look](images/screen-podium.png)
