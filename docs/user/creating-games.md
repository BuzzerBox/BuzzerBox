# Creating games

Games are made on the game master's device, in **Manage games** (*Spiele verwalten*) on the home page. A laptop or
tablet is the most comfortable for it, but a phone works too. You need the BuzzerBox for it, since the games are stored
on it or on a USB stick plugged into it.

## Where games are stored

At the top of *Manage games*, choose the **storage location**: the **BuzzerBox** itself, or a **USB stick** plugged into
it. A game keeps everything in one folder there: its questions, its savegames and its media. That is how a whole game
can be moved or copied in one go.

The latest **version** is a **draft** until its first game. Saving normally updates it in place.
If an edit would make a playable draft unplayable, the box creates a new version automatically.
Versions already played stay unchanged. Each savegame keeps the version it started with.

## The editor

**Create a new game** (*Neues Spiel erstellen*) opens the editor. To change a game, open it in *Manage games* and choose
**New version from it** (*Neue Version daraus*) on a version, or **Edit draft** (*Entwurf bearbeiten*) on a draft (or
**Create questions**, if it has none yet).

The editor has three steps:

### 1. Game

The name of the game and where it is stored, and two settings for the whole game:

- **Media questions** (*Medienfragen*): how questions with an image, video, audio or slideshow start, for each kind of
  media. For example: play the video first, and show the answers after it. Single questions can do it differently.
- **Scoring** (*Wertung*): what an answer graded as **double** is worth (not possible, the points + 1, or double points),
  and what a **wrong answer** costs (the question's points, 1 point, or nothing). A new game has no double grade and no
  deduction. Under **After a wrong answer** choose **Lock the team out until the next question** for
  one try per team. By default all teams can try again, including in existing games. You can combine
  this rule with any deduction.

![The game's settings in the editor: media questions and scoring](images/editor-game.png)

### 2. Rounds and questions

A new quiz starts with a classic round. Name it and add more rounds as needed. The order at the
top is the play order. Every classic round needs at least one complete active question to start.

Add a **Jeopardy** round to play a category board. Start with five categories and five levels from 100 to
500 points. Edit the rows and columns, then open a tile and add questions to its pool. You choose
the difficulty. For example, put five questions in History at 300 and six in Technology at 200.
The row sets the value. Enter a **Solution** for open questions or mark the correct choices.
The host can reveal the solution after closing the tile. Notes always stay private.
The box draws one question uniformly from each pool when starting a new game. Resuming
keeps those choices. A new game can draw the same question again.

Use **Select question** and choose a destination to copy or move several questions.
**Unassigned** holds each round's reserves. Confirming a mode change moves all questions there.
Removing a row or column rescues its questions there too. Deleting a whole round deletes its
reserves. Move questions back to an active list to play them. Classic game preparation shows
how many questions will be skipped. Missing reserve media never interrupts the start.

Each question has:

| Field | What it is |
|---|---|
| **Question text** | What the screen shows. |
| **Points** | What a correct answer is worth, a whole number from 1. |
| **Show answer options** | With options, a question has two to four answers: fill them in and tick the correct ones (at least one). A new question starts with four; **Add answer** (*Antwort hinzufügen*) and the × next to an answer change how many there are. The screen shows them, marked A, B, C, D in the Studio and Daylight looks. Without, the teams answer freely and you grade what they say. |
| **Media** | An image, video or audio file, or a folder of images as a slideshow, see below. |
| **Sequence** | Whether the question and its answers are shown at the start, hidden, or only after the media. By default the game's setting; *Adjust for this question* gives the question its own. |
| **Notes for the game master** | Only you see them on the play page, like presenter notes: the source, a hint, the full answer. |

**Add question** adds one at the end. Drag a question by its handle to move it, and delete it with the bin (*Undo*
brings it back). A question marked *Not complete yet* still lacks its text, an answer or a correct answer, and must be completed before saving an active classic list.

**Questions from another game** (*Fragen aus anderem Spiel*) adds questions you already made: choose where the other
game is stored and the game, tick its questions (or *All*) and **Add** them (*übernehmen*). They come with their answers,
points, notes and media, at the end of this game; a new game's empty first question makes way for them. Their media are
copied into this game's media: a file that is already there with the same content is used as it is, and a different
file with the same name gets a number, like `clip (2).mp4`. The other game stays as it is. Save to keep the questions.

![A question in the editor](images/editor-questions.png)

### 3. Save

**Save game** also saves empty tiles and unfinished questions in pools or reserves. Select an
issue in the summary to jump to the entry. Saving unchanged content keeps the same version.
To play, fill every tile and complete every assigned question. Unassigned questions can
remain unfinished. The version menu still lets you start earlier playable versions.

## Media

### Adding media to a game

Each game has its own media. In the editor's *Media* field of a question, or under *Media* of the game in *Manage
games*:

- **Upload media** (*Medien hochladen*): drag files onto the page or choose them on your device. They are uploaded to
  the BuzzerBox, which can take a while for large videos over WiFi.
- **Use from the USB stick** (*Vom USB-Stick übernehmen*): copies files or whole folders from a USB stick plugged into the
  box. That is much faster for large files: put them on a stick on your computer, plug it into the box, and copy them
  into the game.
- **New folder** keeps the media of a game tidy. A folder of images can be shown as a **slideshow**: choose the folder
  instead of a file, and its images (at least two) are shown one after the other. They start in the order of their
  names (number them like `01.jpg`, `02.jpg`, or `1.jpg` … `10.jpg`, which also sorts right). Below the chosen folder,
  **Order of the images** (*Reihenfolge der Bilder*) lists them: drag an image to another place, or move it with its
  arrows. **Sort by name** (*Nach Namen sortieren*) puts them back in the order of their names. To leave an image out,
  press its minus button: it moves to **Not shown** (*Nicht gezeigt*), where its plus button adds it again at the end. The
  file stays in the folder, and a slideshow keeps at least two images.

Uploading a file that the folder already has asks whether to replace it; every question that shows it shows the new one
then. A file that a version of the game shows can't be renamed, moved or deleted, since the version relies on it.

### Which files work

| Kind | Files |
|---|---|
| Images | `.png`, `.jpg`, `.jpeg`, `.gif`, `.bmp`, `.webp`, `.avif` |
| Video | `.mp4`, `.m4v`, `.webm` |
| Audio | `.mp3`, `.wav`, `.ogg`, `.m4a` |

File names must not contain `\ / : * ? " < > | # %`, since USB sticks don't allow them.

**Videos.** Whether a video plays smoothly depends on what is inside the file, not on its extension. The BuzzerBox
plays **H.264 video with AAC audio in an `.mp4` file, up to 1080p and 30 frames per second** smoothly. `.webm` videos
only play smoothly up to 720p. Videos in **HEVC/H.265** (what iPhones record), AV1 or 4K usually don't play at all or
stutter.

To convert a video, use [HandBrake](https://handbrake.fr/) (preset *Fast 1080p30*) or, on the command line,
[ffmpeg](https://ffmpeg.org/):

```sh
ffmpeg -i input.mov -c:v libx264 -profile:v high -level 4.1 -pix_fmt yuv420p \
  -vf "scale='min(1920,iw)':-2" -c:a aac -b:a 160k -movflags +faststart output.mp4
```

This makes videos wider than 1920 pixels 1080p and keeps smaller ones as they are. **Always try a video on the
BuzzerBox before the game**, on the TV it will be shown on.

## Managing games

Open a game in *Manage games* to see:


- **Versions**, the newest first. The latest is marked *draft* as long as no game was started with it. *New version from
  it* opens the editor with its questions, *Edit draft* the draft itself; a version without savegames can be deleted. A
  version whose media are missing is marked.
- **Savegames**: each time the game was played, with how far it got. They can be renamed or deleted.
- **Media**: the game's media folder.
- **Manage** (*Verwalten*): rename the game, **move or copy** it with everything in it to another storage location (from
  the box to a USB stick and back), or delete it.

Nothing of a game can be changed while it is being played.

![A game opened in Manage games, with its savegame, version and media](images/manage-game.png)

## Moving games between boxes

There are three ways to bring a game to another BuzzerBox:

1. **On a USB stick.** In *Manage games*, *Manage* the game and copy (or move) it to the stick. Plug the stick into the
   other box: the game is there, under the stick's storage location, and can be played from the stick or copied onto
   the box.
2. **Through your device.** **Download** (*Herunterladen*) saves the whole game with its versions, savegames and media
   as one file (`<game>.buzzerbox.tar.gz`). On the other box, **Upload a game** (*Spiel hochladen*) in *Manage games*
   imports it. This also makes a backup of a game.
3. **Only the questions.** **Download without media** (*Ohne Medien herunterladen*) saves the latest version's questions
   as a small `.json` file, for example to send by email. Importing it on another box makes a new game whose media are
   missing until you upload files with the same names, or plug in a stick with them before importing.

*Upload a game* also takes the savegames that older versions of the BuzzerBox downloaded. Their media are copied into
the new game if the USB stick with them is plugged in.
