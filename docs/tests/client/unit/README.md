# Client unit tests

Karma runs the Jasmine specs in Chrome.

[All test areas](../../README.md) · [Running the tests](../../../development.md#tests-and-lint)

## Test cases

| ID | Summary |
| --- | --- |
| [CU0001](CU0001.md) | A correct answer awards the question's full point value. |
| [CU0002](CU0002.md) | Subscribers see the current connection state and no extra loss events during retries. |
| [CU0003](CU0003.md) | A screen follows the initial master status and updates, including games from older servers. |
| [CU0004](CU0004.md) | Every new interruption must last three seconds before the screen displays its notice. |
| [CU0005](CU0005.md) | Switching between a missing master and a local outage preserves the original notice delay. |
| [CU0006](CU0006.md) | The master locks immediately on local connection loss and ignores the screen’s master status. |
| [CU0007](CU0007.md) | Destroying the play view releases the modal and cancels its pending message. |
| [CU0008](CU0008.md) | AppComponent can be instantiated. |
| [CU0009](CU0009.md) | The app title is 'client'. |
| [CU0010](CU0010.md) | The app renders the Angular router outlet. |
| [CU0011](CU0011.md) | ChooseComponent can be instantiated. |
| [CU0012](CU0012.md) | ModesHelper takes mode IDs separated by commas, with spaces around them. |
| [CU0013](CU0013.md) | ModesHelper reads the modes in their order, lower-cased and each once, and nothing for a missing or invalid value. |
| [CU0014](CU0014.md) | ModesHelper runs every mode of the build, the quiz first, if MODES doesn't say. |
| [CU0015](CU0015.md) | ModesHelper keeps the order of MODES, leaves out modes the build doesn't have, and falls back to the quiz. |
| [CU0016](CU0016.md) | ModesHelper runs the quiz, not nothing, for a MODES without a mode of the build. |
| [CU0017](CU0017.md) | BreathHelper has one keyframe per frame at 25 fps, each held until the next. |
| [CU0018](CU0018.md) | BreathHelper goes from rest to full at half time and back, as the CSS animation did. |
| [CU0019](CU0019.md) | BreathHelper eases in and out: slow at the ends, fast in the middle. |
| [CU0020](CU0020.md) | BreathHelper matches CSS ease-in-out. |
| [CU0021](CU0021.md) | BreathHelper breathes for a minute, and starts over when asked again. |
| [CU0022](CU0022.md) | BuzzerNameHelper names a wireless buzzer after its color. |
| [CU0023](CU0023.md) | BuzzerNameHelper names one without a color after its MAC address. |
| [CU0024](CU0024.md) | BuzzerNameHelper tells buzzers of the same color apart by their MAC addresses. |
| [CU0025](CU0025.md) | BuzzerNameHelper keeps the name a buzzer of the box has in the config. |
| [CU0026](CU0026.md) | BuzzerNameHelper names them in the language of the master. |
| [CU0027](CU0027.md) | GameStateHelper remembers the marked team whose answer was graded correct or double. |
| [CU0028](CU0028.md) | GameStateHelper doesn't count a wrong answer or a team that isn't marked as graded. |
| [CU0029](CU0029.md) | GameStateHelper forgets the graded answer when the team is unmarked or the question changes. |
| [CU0030](CU0030.md) | GameStateHelper tells questions with several correct answer options. |
| [CU0031](CU0031.md) | GameStateHelper counts the correct answers that were revealed. |
| [CU0032](CU0032.md) | KioskHelper.isTouchDisplay takes the flag from the URL and remembers it for the pages after. |
| [CU0033](CU0033.md) | KioskHelper.isTouchDisplay is off for every other device. |
| [CU0034](CU0034.md) | KioskHelper.isTouchDisplay works without a usable storage. |
| [CU0035](CU0035.md) | MediaHelper tells the kind of media. |
| [CU0036](CU0036.md) | MediaHelper starts questions as the game default for their kind of media says, unless they have their own config. |
| [CU0037](CU0037.md) | MediaHelper falls back to the built-in default for kinds the game does not set. |
| [CU0038](CU0038.md) | ScoringHelper scores as before the settings existed when a game has none. |
| [CU0039](CU0039.md) | ScoringHelper starts new games without a double grade or deduction. |
| [CU0040](CU0040.md) | ScoringHelper awards twice the points, or one more, for a double answer. |
| [CU0041](CU0041.md) | ScoringHelper deducts the points of the question, one point or nothing for a wrong answer. |
| [CU0042](CU0042.md) | ScoringHelper allows a double grade only in games that have it. |
| [CU0043](CU0043.md) | ScoringHelper compares the scoring, also with missing settings. |
| [CU0044](CU0044.md) | ScoringHelper accepts only known settings. |
| [CU0045](CU0045.md) | TeamColorHelper gives a team the color of its buzzer, wherever it is in the list. |
| [CU0046](CU0046.md) | TeamColorHelper puts teams without a buzzer index on the buzzers in order. |
| [CU0047](CU0047.md) | TeamColorHelper gives the teams of a full box different colors. |
| [CU0048](CU0048.md) | TeamColorHelper gives a team the color the server put on it, e.g. of its buzzer's case. |
| [CU0049](CU0049.md) | TeamColorHelper gives a buzzer its own color, or else the one of its index. |
| [CU0050](CU0050.md) | TeamColorHelper writes white on black, and else the theme's text on a team's color. |
| [CU0051](CU0051.md) | TeamHelper names a new team after the color of its buzzer, numbering the same colors. |
| [CU0052](CU0052.md) | TeamHelper names it in the language of the master. |
| [CU0053](CU0053.md) | TeamHelper numbers a team without a color of a case. |
| [CU0054](CU0054.md) | TeamHelper skips a numbered name another team has already. |
| [CU0055](CU0055.md) | TeamHelper accepts different names. |
| [CU0056](CU0056.md) | TeamHelper marks the teams with the same name, ignoring case and spaces. |
| [CU0057](CU0057.md) | TeamHelper ignores teams that do not play and empty names. |
| [CU0058](CU0058.md) | German and English translations have matching keys and placeholders. |
| [CU0059](CU0059.md) | Counted translations include singular and plural forms. |
| [CU0060](CU0060.md) | The translation helper fills in the parameters. |
| [CU0061](CU0061.md) | The translation helper follows the language. |
| [CU0062](CU0062.md) | The translation helper returns an unknown key and leaves a missing parameter as it is. |
| [CU0063](CU0063.md) | The translation helper chooses the form of a text by its number. |
| [CU0064](CU0064.md) | LanguageService starts in the default language, English. |
| [CU0065](CU0065.md) | LanguageService changes the language of the pipe and of t(), and remembers it. |
| [CU0066](CU0066.md) | LanguageService starts in the language it remembers. |
| [CU0067](CU0067.md) | LanguageService ignores a language it does not know. |
| [CU0068](CU0068.md) | BoxSettingsComponent shows the settings without letting them be changed by default. |
| [CU0069](CU0069.md) | BoxSettingsComponent offers each mode alone and all of them starting with each, for MODES. |
| [CU0070](CU0070.md) | BoxSettingsComponent names the modes in its choices, and keeps a MODES set by hand. |
| [CU0071](CU0071.md) | BoxSettingsComponent shows the updates only on a box without the quiz, which has no home page with them. |
| [CU0072](CU0072.md) | BoxSettingsComponent saves only the changed settings when the file allows editing. |
| [CU0073](CU0073.md) | BoxSettingsComponent shows no master PIN as "Keine" and edits it as an empty field. |
| [CU0074](CU0074.md) | BoxSettingsComponent offers the resolution and scale as a choice, keeping a value set by hand. |
| [CU0075](CU0075.md) | BoxSettingsComponent shows the touch display's settings only with a touch display. |
| [CU0076](CU0076.md) | BoxSettingsComponent offers only the 10" touch display in landscape, keeping another one set by hand. |
| [CU0077](CU0077.md) | BoxSettingsComponent lists the SSH keys, and only lets them be changed when the file allows it. |
| [CU0078](CU0078.md) | BoxSettingsComponent adds and removes SSH keys, refusing private keys. |
| [CU0079](CU0079.md) | BoxSettingsComponent shows the hardware. |
| [CU0080](CU0080.md) | BoxSettingsComponent sets whether the box has analog buzzers. |
| [CU0081](CU0081.md) | BoxSettingsComponent keeps the SSH keys usable while the settings are edited, but hides the hardware. |
| [CU0082](CU0082.md) | BoxSettingsComponent refuses an Ethernet address in the WiFi network. |
| [CU0083](CU0083.md) | BoxSettingsComponent asks before leaving with unsaved changes. |
| [CU0084](CU0084.md) | BoxSettingsComponent shows its texts in English. |
| [CU0085](CU0085.md) | DialogCopyQuestionsComponent offers the games with questions, this one too. |
| [CU0086](CU0086.md) | DialogCopyQuestionsComponent copies the picked questions in the order of the other game and closes with them. |
| [CU0087](CU0087.md) | DialogCopyQuestionsComponent says which media the other game doesn't have. |
| [CU0088](CU0088.md) | DialogCopyQuestionsComponent copies nothing without a picked question. |
| [CU0089](CU0089.md) | ErrorPageComponent can be instantiated. |
| [CU0090](CU0090.md) | FileDropEventsDirective can be instantiated. |
| [CU0091](CU0091.md) | FileUploadFormComponent can be instantiated. |
| [CU0092](CU0092.md) | Master redirects always resolve to an accessible page. |
| [CU0093](CU0093.md) | RouteGuard takes a master back to its start page after the server was reset in the middle of the setup. |
| [CU0094](CU0094.md) | RouteGuard shows the scores again, not the already registered page, after the game ended. |
| [CU0095](CU0095.md) | RouteGuard shows the already registered page only to a refused master. |
| [CU0096](CU0096.md) | RouteGuard lets the master open the pages of the extensions while no game is set up, but not those of their modes. |
| [CU0097](CU0097.md) | RouteGuard only shows the pages of the mode that is on, starting with its first. |
| [CU0098](CU0098.md) | RouteGuard also lets the master open the box's settings on a box without the quiz. |
| [CU0099](CU0099.md) | RouteGuard ignores a mode this build doesn't know. |
| [CU0100](CU0100.md) | MasterAlreadyRegisteredComponent says that another device is in a game. |
| [CU0101](CU0101.md) | MasterAlreadyRegisteredComponent says when this device was taken over from. |
| [CU0102](CU0102.md) | MasterAlreadyRegisteredComponent takes over only once confirmed. |
| [CU0103](CU0103.md) | MasterAlreadyRegisteredComponent asks for the master PIN, and sends only a valid one. |
| [CU0104](CU0104.md) | MasterAlreadyRegisteredComponent says how long to wait after too many wrong PINs. |
| [CU0105](CU0105.md) | MediaQuestionDisplayOrderConfigurationComponent can be instantiated. |
| [CU0106](CU0106.md) | MediaQuestionDisplayOrderConfigurationComponent offers playing without showing the answers for video and audio only. |
| [CU0107](CU0107.md) | MediaQuestionDisplayOrderConfigurationComponent plays the media and keeps the answers hidden. |
| [CU0108](CU0108.md) | MediaQuestionDisplayOrderConfigurationComponent hides the media with "Beides verbergen", also a video's first frame. |
| [CU0109](CU0109.md) | MediaQuestionDisplayOrderConfigurationComponent reads the presets back from saved questions, also those saved with the media paused. |
| [CU0110](CU0110.md) | MediaQuestionDisplayOrderConfigurationComponent falls back to "Beides verbergen" when the media is no longer a video or audio. |
| [CU0111](CU0111.md) | PlayComponent can be instantiated. |
| [CU0112](CU0112.md) | PrepareGameComponent shows the active teams on the screens as they are entered, and takes them off when the page is left. |
| [CU0113](CU0113.md) | PrepareGameComponent marks the team whose name is being edited. |
| [CU0114](CU0114.md) | PrepareGameComponent offers no choice without wireless buzzers and shows those of the box. |
| [CU0115](CU0115.md) | PrepareGameComponent shows the buzzers of one kind only and switches between them. |
| [CU0116](CU0116.md) | PrepareGameComponent keeps the buzzers of the box when the wireless ones are offline. |
| [CU0117](CU0117.md) | PrepareGameComponent switches a new game to a wireless buzzer that comes online, until the master chose or changed the teams. |
| [CU0118](CU0118.md) | PrepareGameComponent continues a game of the box with its buzzers although wireless ones are online. |
| [CU0119](CU0119.md) | PrepareGameComponent adds a wireless buzzer that turns up, keeping what was entered. |
| [CU0120](CU0120.md) | PrepareGameComponent keeps wireless names when buzzers return in another order. |
| [CU0121](CU0121.md) | PrepareGameComponent continues a wireless game with the wireless buzzers, and warns when switching away. |
| [CU0122](CU0122.md) | PrepareGameComponent shows the colors of the cases and tells which teams share one. |
| [CU0123](CU0123.md) | PrepareGameComponent names new teams after the color of their buzzer, until the name is changed by hand. |
| [CU0124](CU0124.md) | PrepareGameComponent offers only the wireless buzzers on a box without analog ones, also before one is online. |
| [CU0125](CU0125.md) | PrepareGameComponent drops the teams of a game played with analog buzzers on a box without them. |
| [CU0126](CU0126.md) | PrepareGameComponent keeps the names of a continued game. |
| [CU0127](CU0127.md) | SelectMediaComponent shows the folder's images by name until the question has an order of its own. |
| [CU0128](CU0128.md) | SelectMediaComponent moves a slide and passes the new order on. |
| [CU0129](CU0129.md) | SelectMediaComponent doesn't move a slide beyond the ends. |
| [CU0130](CU0130.md) | SelectMediaComponent sorts the slides by name again. |
| [CU0131](CU0131.md) | SelectMediaComponent sorts only the shown slides and leaves the others out. |
| [CU0132](CU0132.md) | SelectMediaComponent leaves a slide out and lists it as not shown. |
| [CU0133](CU0133.md) | SelectMediaComponent keeps at least two slides. |
| [CU0134](CU0134.md) | SelectMediaComponent adds a left-out slide again at the end. |
| [CU0135](CU0135.md) | SelectMediaComponent can be instantiated. |
| [CU0136](CU0136.md) | SetupComponent keeps the number of answers a question has, from 2 to 4. |
| [CU0137](CU0137.md) | SetupComponent starts new questions with 4 answers. |
| [CU0138](CU0138.md) | SetupComponent removes an answer, moving the ones after it up, but not below 2. |
| [CU0139](CU0139.md) | SetupComponent adds an empty answer that has to be filled in. |
| [CU0140](CU0140.md) | SetupComponent only counts a correct answer that is in use. |
| [CU0141](CU0141.md) | SetupComponent adds them after the questions there are. |
| [CU0142](CU0142.md) | SetupComponent replaces the empty question a new game starts with. |
| [CU0143](CU0143.md) | SetupComponent saves over the version it edits, which the server overwrites while it is a draft. |
| [CU0144](CU0144.md) | SetupComponent goes on from the new version once the played one got a successor. |
| [CU0145](CU0145.md) | SetupComponent can be instantiated. |
| [CU0146](CU0146.md) | StartComponent can be instantiated. |
| [CU0147](CU0147.md) | ToolbarMasterComponent can be instantiated. |
| [CU0148](CU0148.md) | WirelessBuzzersComponent shows nothing without buzzers. |
| [CU0149](CU0149.md) | WirelessBuzzersComponent shows the buzzers that are online over WiFi, with their color, firmware and battery. |
| [CU0150](CU0150.md) | WirelessBuzzersComponent shows a buzzer that is plugged in and online once, with both connections, first. |
| [CU0151](CU0151.md) | WirelessBuzzersComponent shows a buzzer only plugged in over USB. |
| [CU0152](CU0152.md) | WirelessBuzzersComponent shows a buzzer that plays over USB, and whether its WiFi works. |
| [CU0153](CU0153.md) | WirelessBuzzersComponent shows WiFi for a buzzer that plays over USB only when its WiFi works. |
| [CU0154](CU0154.md) | WirelessBuzzersComponent shows the bars of the battery. |
| [CU0155](CU0155.md) | WirelessBuzzersComponent lets a detected buzzer be adopted. |
| [CU0156](CU0156.md) | WirelessBuzzersComponent shows the WiFi it was given, without a button, and when it is connected. |
| [CU0157](CU0157.md) | WirelessBuzzersComponent shows a buzzer adopted before, which can be adopted again. |
| [CU0158](CU0158.md) | WirelessBuzzersComponent tells about the WiFi of another box. |
| [CU0159](CU0159.md) | WirelessBuzzersComponent shows why adopting failed, and lets it be tried again. |
| [CU0160](CU0160.md) | WirelessBuzzersComponent has no button while it is busy. |
| [CU0161](CU0161.md) | Adoption sends the selected case color. |
| [CU0162](CU0162.md) | Adoption preserves the color when no choice is made. |
| [CU0163](CU0163.md) | A previously configured buzzer keeps its color across boxes. |
| [CU0164](CU0164.md) | A buzzer without WiFi retains its existing case color. |
| [CU0165](CU0165.md) | The device menu changes an adopted buzzer’s color. |
| [CU0166](CU0166.md) | The device menu can preserve the original color. |
| [CU0167](CU0167.md) | The palette excludes red and green and preserves black and white. |
| [CU0168](CU0168.md) | Case color editing requires compatible firmware. |
| [CU0169](CU0169.md) | The buzzer label distinguishes devices sharing a color. |
| [CU0170](CU0170.md) | USB color changes appear before the next heartbeat. |
| [CU0171](CU0171.md) | ConnectComponent can be instantiated. |
| [CU0172](CU0172.md) | ConnectComponent shows the teams the master is entering. |
| [CU0173](CU0173.md) | ConnectComponent highlights the team that is being edited. |
| [CU0174](CU0174.md) | The screen guard waits on the connect page until a game is there, as before. |
| [CU0175](CU0175.md) | The screen guard only shows the pages of the mode that is on, starting with its first. |
| [CU0176](CU0176.md) | The screen guard goes back to the quiz from a page of a mode that was switched off. |
| [CU0177](CU0177.md) | MainComponent can be instantiated. |
| [CU0178](CU0178.md) | ConfigService can be instantiated. |
| [CU0179](CU0179.md) | FileService can be instantiated. |
| [CU0180](CU0180.md) | GameScreenService can be instantiated. |
| [CU0181](CU0181.md) | GameService tells the server the language of the master when it registers and when it changes. |
| [CU0182](CU0182.md) | GameService only changes the language of a device that is not the master. |
| [CU0183](CU0183.md) | GameService lets a screen follow the language of the master. |
| [CU0184](CU0184.md) | GameService keeps the language of the master whatever the server sends. |
| [CU0185](CU0185.md) | GameService shows a refused master the page about the other master. |
| [CU0186](CU0186.md) | GameService lets a refused master try again by itself after the server closed its connection. |
| [CU0187](CU0187.md) | GameService takes over, also when registering again after a reconnect. |
| [CU0188](CU0188.md) | GameService asks for the PIN instead of trying again by itself. |
| [CU0189](CU0189.md) | GameService sends the PIN once, and takes over if that was what it was asked for. |
| [CU0190](CU0190.md) | GameService keeps the master token and sends it when it registers again, until the server no longer knows it. |
| [CU0191](CU0191.md) | GameService sends the same device ID with every registration. |
| [CU0192](CU0192.md) | GameService stops taking over once it joined the running game. |
| [CU0193](CU0193.md) | GameService starts the game right after it was set up, and then shows the play page. |
| [CU0194](CU0194.md) | GameService goes on with the running game right after rejoining it. |
| [CU0195](CU0195.md) | Registration retry delays increase to a maximum of 15 seconds. |
| [CU0196](CU0196.md) | GameService does not try again by itself while the user decides whether to take over. |
| [CU0197](CU0197.md) | GameService drops the storage token when it was taken over from. |
| [CU0198](CU0198.md) | GameService does not try to get back in by itself after it was taken over from. |
| [CU0199](CU0199.md) | Late subscribers receive the most recent USB buzzer list. |
| [CU0200](CU0200.md) | The game service asks the server to adopt a USB buzzer. |
| [CU0201](CU0201.md) | GameService takes the buzzers the server found later and tells about them. |
| [CU0202](CU0202.md) | GameService puts a saved team back on its UDP buzzer by ID, wherever that buzzer is now. |
| [CU0203](CU0203.md) | GameService gives the teams of a new game the colors of their buzzers, as on the screens. |
| [CU0204](CU0204.md) | GameService drops a saved team whose UDP buzzer is not there, and keeps teams of the box off UDP buzzers. |
| [CU0205](CU0205.md) | WebSocketService can be instantiated. |
| [CU0206](CU0206.md) | WebSocketService sends what waited for the first connection once it is made. |
| [CU0207](CU0207.md) | WebSocketService sends what the reconnect handlers send before what waited for the connection. |
| [CU0208](CU0208.md) | LoadingSpinnerComponent can be instantiated. |
| [CU0209](CU0209.md) | AnswerOptionsComponent can be instantiated. |
| [CU0210](CU0210.md) | BuzzerLockComponent stays in the background while the buzzers are free. |
| [CU0211](CU0211.md) | BuzzerLockComponent stands out and names the team that buzzed while the buzzers are locked. |
| [CU0212](CU0212.md) | BuzzerLockComponent releases the buzzers once confirmed. |
| [CU0213](CU0213.md) | BuzzerLockComponent keeps the buzzers locked when the confirmation is cancelled. |
| [CU0214](CU0214.md) | BuzzerLockComponent doesn't release another team that buzzed while the confirmation was open. |
| [CU0215](CU0215.md) | BuzzerLockComponent releases free buzzers again without asking. |
| [CU0216](CU0216.md) | BuzzerLockComponent releases without asking once the answer was graded correct, since the team keeps its points. |
| [CU0217](CU0217.md) | BuzzerLockComponent offers to grade an answer that wasn't graded yet. |
| [CU0218](CU0218.md) | BuzzerLockComponent doesn't offer to grade an answer that was graded correct. |
| [CU0219](CU0219.md) | DialogConfirmEndingGameComponent can be instantiated. |
| [CU0220](CU0220.md) | DialogGradeAnswerComponent repeats the question, which it may cover on a small screen. |
| [CU0221](CU0221.md) | DialogGradeAnswerComponent shows no question box without a question text. |
| [CU0222](CU0222.md) | DialogGradeAnswerComponent closes without a grade with the X. |
| [CU0223](CU0223.md) | DialogGradeAnswerComponent has nothing on top of the X. |
| [CU0224](CU0224.md) | DialogGradeAnswerComponent closes without a grade with "Später bewerten". |
| [CU0225](CU0225.md) | DialogGradeAnswerComponent releases without a grade once confirmed. |
| [CU0226](CU0226.md) | DialogGradeAnswerComponent goes back to grading when the release is cancelled. |
| [CU0227](CU0227.md) | DialogGradeAnswerComponent drops the confirmation when it closes meanwhile. |
| [CU0228](CU0228.md) | DialogGradeAnswerComponent offers double points and a deduction for a wrong answer by default. |
| [CU0229](CU0229.md) | DialogGradeAnswerComponent offers no double grade in a game without it. |
| [CU0230](CU0230.md) | DialogGradeAnswerComponent offers a bonus of one point in a game that has it. |
| [CU0231](CU0231.md) | DialogGradeAnswerComponent shows what a wrong answer costs. |
| [CU0232](CU0232.md) | DialogGradeAnswerComponent shows the answer options as a choice, with the picked one checked. |
| [CU0233](CU0233.md) | DialogGradeAnswerComponent aligns a correct answer's text on the left like the others, with only its check on the right. |
| [CU0234](CU0234.md) | DialogGradeAnswerComponent makes the grade buttons equally wide. |
| [CU0235](CU0235.md) | DialogGradeAnswerComponent lines the grade buttons up with the answer options. |
| [CU0236](CU0236.md) | DialogGradeAnswerComponent says that without a choice no answer is revealed. |
| [CU0237](CU0237.md) | DialogGradeAnswerComponent says how many are left to find after the picked one. |
| [CU0238](CU0238.md) | DialogGradeAnswerComponent says nothing more for the last one. |
| [CU0239](CU0239.md) | DialogGradeAnswerComponent keeps its size when an answer is picked. |
| [CU0240](CU0240.md) | MediaQuestionComponent can be instantiated. |
| [CU0241](CU0241.md) | MediaRemoteComponent can be instantiated. |
| [CU0242](CU0242.md) | MediaRemoteComponent shows a muted volume as 0. |
| [CU0243](CU0243.md) | MediaRemoteComponent keeps the volume when muting, and brings it back when turning the sound on. |
| [CU0244](CU0244.md) | MediaRemoteComponent mutes when the slider goes to 0, keeping the volume. |
| [CU0245](CU0245.md) | Dragging to zero preserves the volume from the start of the drag. |
| [CU0246](CU0246.md) | MediaRemoteComponent turns the sound on when the slider leaves 0. |
| [CU0247](CU0247.md) | MediaRemoteComponent turns the sound on at the default volume when there is none to bring back. |
| [CU0248](CU0248.md) | NextQuestionPreviewComponent shows the question after the current one, with its answers and the correct one marked. |
| [CU0249](CU0249.md) | NextQuestionPreviewComponent shows the first question on the welcome screen. |
| [CU0250](CU0250.md) | NextQuestionPreviewComponent shows a video by its frame and leaves out answers of a question without options. |
| [CU0251](CU0251.md) | NextQuestionPreviewComponent shows nothing after the last question. |
| [CU0252](CU0252.md) | NextQuestionPreviewComponent starts folded when nothing is remembered. |
| [CU0253](CU0253.md) | NextQuestionPreviewComponent folds into one line and remembers it. |
| [CU0254](CU0254.md) | PlayUiComponent can be instantiated. |
| [CU0255](CU0255.md) | PlayUiComponent puts every other team on the left of the screens, from the first. |
| [CU0256](CU0256.md) | PlayUiComponent gives the master one column for up to 4 teams, with the same sides as the screens. |
| [CU0257](CU0257.md) | PlayUiComponent splits more than 4 teams between both sides on the master too. |
| [CU0258](CU0258.md) | QuestionPaneComponent says on the screens only that more answers are left to find, while some are. |
| [CU0259](CU0259.md) | QuestionPaneComponent counts the found answers on the master. |
| [CU0260](CU0260.md) | QuestionPaneComponent counts nothing for a question with one correct answer or without answer options. |
| [CU0261](CU0261.md) | QuestionPaneComponent reveals the hidden question once confirmed. |
| [CU0262](CU0262.md) | QuestionPaneComponent leaves it hidden when cancelled. |
| [CU0263](CU0263.md) | QuestionPaneComponent reveals the hidden answers once confirmed. |
| [CU0264](CU0264.md) | QuestionPaneComponent offers nothing for a single hidden answer; the tap belongs to the outline around them. |
| [CU0265](CU0265.md) | QuestionPaneComponent can't reveal answers that are shown. |
| [CU0266](CU0266.md) | QuestionPaneComponent says when the part would appear by itself. |
| [CU0267](CU0267.md) | QuestionPaneComponent asks only once at a time. |
| [CU0268](CU0268.md) | QuestionPaneComponent doesn't ask about a visible question. |
| [CU0269](CU0269.md) | QuestionPaneComponent doesn't reveal after the question changed meanwhile. |
| [CU0270](CU0270.md) | QuestionPaneComponent leaves the state to the icon and the action when the button toggles. |
| [CU0271](CU0271.md) | QuestionPaneComponent says briefly when a hidden part waits for the media. |
| [CU0272](CU0272.md) | QuestionPaneComponent says nothing about waiting for media that has no end. |
| [CU0273](CU0273.md) | QuestionPaneComponent says the state when the button has no action. |
| [CU0274](CU0274.md) | QuestionPaneComponent keeps the whole sentence in the tooltip. |
| [CU0275](CU0275.md) | QuestionPaneComponent can be instantiated. |
| [CU0276](CU0276.md) | ScoreBoardComponent can be instantiated. |
| [CU0277](CU0277.md) | ScoreBoardComponent gives teams with the same points the same place. |
| [CU0278](CU0278.md) | ScoreBoardComponent puts the winner in the middle of the podium. |
| [CU0279](CU0279.md) | TeamCardComponent shows how the wireless buzzer of the team is connected. |
| [CU0280](CU0280.md) | TeamCardComponent shows no connection for a buzzer of the box, nor on the screens. |
| [CU0281](CU0281.md) | TeamCardComponent lights up when its team buzzed, and the other teams step back. |
| [CU0282](CU0282.md) | TeamCardComponent counts up to new points and shows the change above them for a moment. |
| [CU0283](CU0283.md) | TeamCardComponent shows a deduction with a minus sign. |
| [CU0284](CU0284.md) | TeamCardComponent flashes after its answer was graded. |
| [CU0285](CU0285.md) | TeamCardComponent shows the previous look in the classic theme: the new points right away, without effects. |
| [CU0286](CU0286.md) | TeamCardComponent wears the crown only while its team leads. |
| [CU0287](CU0287.md) | ScreenThemeHelper falls back to the default theme for states from before themes and for unknown themes. |
| [CU0288](CU0288.md) | ScreenThemeHelper keeps the previous look as the classic theme. |
| [CU0289](CU0289.md) | ScreenThemeHelper puts the theme onto the page and remembers it for the waiting screen. |
| [CU0290](CU0290.md) | ScreenThemeHelper has themes with unique IDs. |
| [CU0291](CU0291.md) | VirtualDevBoardComponent can be instantiated. |
| [CU0292](CU0292.md) | VirtualDevBoardComponent sends the key bound to a buzzer and the soft release key. |
| [CU0293](CU0293.md) | The guard blocks a WebSocket before the network constructor runs. |
| [CU0294](CU0294.md) | The guard reports an attempt even when RxJS handles the connection error. |
| [CU0295](CU0295.md) | The guard clears the attempt count after reporting a failed spec. |
| [CU0296](CU0296.md) | A destroyed GameService stops registering the master on reconnect. |
| [CU0297](CU0297.md) | A design inherits the base palette and updates derived colors without overwriting result colors. |
| [CU0298](CU0298.md) | Selecting Classic clears custom CSS properties. |
| [CU0299](CU0299.md) | Low contrast gives a warning while invalid color values and image paths are refused. |
| [CU0300](CU0300.md) | Quality settings preserve image proportions and never enlarge small images. |
| [CU0301](CU0301.md) | Resizing preserves a transparent PNG and invalid image bytes fail decoding. |
| [CU0302](CU0302.md) | Editing the title and resetting one color leaves the saved template untouched. |
| [CU0303](CU0303.md) | An edit requires a valid name and write access to the original location. |
| [CU0304](CU0304.md) | The editor follows its original USB stick through removal, read-only access and reinsertion. |
| [CU0305](CU0305.md) | Team selection and manual exclusions survive type changes and new box IDs. |
| [CU0306](CU0306.md) | Enter leaves a team field only when its name is valid. |
| [CU0307](CU0307.md) | Failed setup restores registration after ignoring an intervening press. |
| [CU0308](CU0308.md) | An accepted reconnect renews empty registration and rejects stale events. |
| [CU0309](CU0309.md) | The picker blocks imports through deletion and refresh and publishes the imported logo after a retry. |
| [CU0310](CU0310.md) | ScoringHelper accepts a boolean lockout rule and treats missing and false as equivalent. |
| [CU0311](CU0311.md) | Saved exclusions follow replacement box IDs and stable radio IDs without needing any marks. |
| [CU0312](CU0312.md) | The screen identifies the locked team separately from the team answering. |
| [CU0313](CU0313.md) | Legacy savegames preserve position and media defaults across a bundle round trip. |
| [CU0314](CU0314.md) | Grid edits preserve each pool and rescue questions from removed categories. |
| [CU0315](CU0315.md) | Moving preserves question IDs and copying duplicates nested media independently. |
| [CU0316](CU0316.md) | Reassigning one rescued question makes a classic round with incomplete reserves playable. |
| [CU0317](CU0317.md) | Open pool questions need solutions and choice questions need a correct option. |
| [CU0318](CU0318.md) | Navigation resolves question IDs after reorder and rejects obsolete contexts. |
| [CU0319](CU0319.md) | Reordering and undoing a deletion restore the original question ID and media. |
| [CU0320](CU0320.md) | A failed save preserves an unfinished pool for a second attempt. |
| [CU0321](CU0321.md) | The master waits for confirmed round changes and ignores delayed acknowledgements. |
| [CU0322](CU0322.md) | Direct navigation to a mixed draft with an empty tile blocks preparation before registration. |
| [CU0323](CU0323.md) | The copy dialog checks classic question requirements before transferring by ID. |
| [CU0324](CU0324.md) | Master selection stays local until a single tile ID is confirmed. |
| [CU0325](CU0325.md) | Moving to another page discards the previous local selection. |
| [CU0326](CU0326.md) | The audience board leaves used cells empty and hides host controls. |
