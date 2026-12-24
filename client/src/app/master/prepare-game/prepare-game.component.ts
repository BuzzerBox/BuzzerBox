import {Rounds, IRound, boardProgress} from '../../../../../shared/shared';
import {BuzzerNameHelper} from '../../helper/buzzer-name.helper';
import {t, tn} from '../../i18n/i18n';
import {Component, OnDestroy, OnInit, ViewChild, ViewChildren, ElementRef, QueryList} from '@angular/core';
import {Router} from '@angular/router';
import {Subject, Subscription} from 'rxjs';
import {debounceTime} from 'rxjs/operators';
import {UntypedFormControl, UntypedFormGroup, Validators} from '@angular/forms';
import {MatDialog} from '@angular/material/dialog';
import {
  BuzzerHelper,
  IBuzzer, ITeamBuzzersPressed,
  IDirectoryTree,
  IDisplayTheme,
  THEME_MEDIA_FOLDER,
  isSnapshot,
  IGameDefinition,
  IGameInstanceState,
  IGameState,
  IPreviewTeam,
  ITeam,
  MediaHelper,
  StorageApiHelper
} from '../../../../../shared/shared';
import {GameService} from '../../services/game.service';
import {TeamColorHelper} from '../../helper/team-color.helper';
import {TeamHelper} from '../../helper/team.helper';
import {IGameRef, StorageService} from '../../services/storage.service';
import {GameFileHelper} from '../../helper/game-file.helper';
import {IPrepareNavigationState} from '../game-navigation';
import {baseUrlMaster, pathsMaster} from '../paths-master';
import {DialogConfirmComponent, IDialogConfirmData} from '../../shared/dialog-confirm/dialog-confirm.component';
import {ThemePickerComponent} from '../theme-editor/theme-picker.component';
import {ScreenThemeHelper} from '../../themes/screen-theme.helper';

interface ITeamRow {
  buzzer: IBuzzer;
  buzzerIndex: number;
  // the team of the continued state that is on this buzzer, if any
  team?: ITeam;
  controlName: string;
  // the name a new team on it started with, which follows the buzzer's color until it is changed by hand
  defaultName?: string;
  excluded?: boolean;
  flash?: ReturnType<typeof setTimeout>;
}

interface IMissingMedia {
  questionNumber: number;
  path: string;
}

/**
 * Chooses the teams before a stored game is played, for a new state or one that is continued, and sets the game up
 */
@Component({
    selector: 'app-prepare-game',
    templateUrl: './prepare-game.component.html',
    styleUrls: ['./prepare-game.component.css'],
    standalone: false
})
export class PrepareGameComponent implements OnInit, OnDestroy {
  // like in the game, at least two teams have to play
  public readonly MIN_TEAMS = 2;
  private static readonly PREVIEW_DELAY_MS = 300;
  public readonly homeUrl = '/' + baseUrlMaster + pathsMaster.home;

  public navigation: IPrepareNavigationState;
  public ref: IGameRef = null;
  public definition: IGameDefinition = null;
  public state: IGameInstanceState = null;
  // the state's progress with its teams on the buzzers that are there now
  private mappedGameState: IGameState;
  public rows: ITeamRow[] = [];
  public teamsFormGroup = new UntypedFormGroup({}, {validators: TeamHelper.distinctNamesValidator});
  public readonly nameErrorStateMatcher = TeamHelper.nameErrorStateMatcher;
  // the buzzers of the box ('serial') or the wireless ones ('udp'): a game is played with one kind only, see
  // BuzzerHelper.isMixed
  public buzzerType: IBuzzer['type'] = 'serial';
  // set once the kind of buzzers no longer follows which ones are online: chosen by hand, or by a continued game
  private buzzerTypeFixed = false;
  public stateName = new UntypedFormControl(GameFileHelper.makeStateName(), Validators.required);
  public error: string = null;
  public starting = false;
  // media the questions show that aren't in the game's media folder, e.g. deleted or never copied in
  public missingMedia: IMissingMedia[] = [];
  public mediaCheckError: string = null;
  // how the screens look in this game
  @ViewChild(ThemePickerComponent) picker: ThemePickerComponent;
  public display: IDisplayTheme = {themeId: ScreenThemeHelper.getLastChosen().id};
  private hasChosenTheme = false;
  @ViewChildren('teamInput') private teamInputs: QueryList<ElementRef<HTMLInputElement>>;
  private readonly subscriptions = new Subscription();
  private destroyed = false;
  private readonly drafts = new Map<string, {control: UntypedFormControl; defaultName?: string; excluded?: boolean}>();
  public wrongType = false;
  public startFailed = false;
  private hintTimer: ReturnType<typeof setTimeout>;
  // the screens show the teams while they are entered, a moment after the last change, see sendPreview()
  private readonly previewChanged = new Subject<void>();
  private previewSubscription: Subscription;
  private formSubscription: Subscription;
  // the team whose name field has the focus, which the screens highlight
  private editingControlName: string | null = null;

  constructor(private game: GameService, private storage: StorageService, private router: Router, private dialog: MatDialog) {
    game.useAsMaster();
    this.previewSubscription = this.previewChanged.pipe(debounceTime(PrepareGameComponent.PREVIEW_DELAY_MS))
      .subscribe(() => this.sendPreview());
    this.watchTeamsForm();
    this.navigation = (history.state as IPrepareNavigationState)?.gameName ? history.state : null;
  }

  async ngOnInit(): Promise<void> {
    if (this.navigation == null) {
      this.router.navigate([this.homeUrl]);
      return;
    }
    try {
      const location = await this.storage.getLocation(this.navigation.locationId);
      if (location == null) {
        throw new Error(t('storage.error.locationGone'));
      }
      this.ref = {location, gameName: this.navigation.gameName};
      // Publish the definition last. It creates the picker, which must receive the saved theme on its first render.
      const definition = await this.storage.getVersion(this.ref, this.navigation.gameVersion);
      if (this.navigation.stateName != null) {
        this.state = await this.storage.getState(this.ref, this.navigation.stateName);
      }
      const block = Rounds.startBlock(definition.rounds);
      this.oneTry = this.state?.gameState?.oneTryPerTile ?? true;
      if (block) { this.error = t('rounds.' + block); return; }
      this.definition = definition;
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
      return;
    }
    // a continued game keeps its theme; one from before themes gets the default
    if (this.state != null) {
      const custom = this.state.gameState?.customTheme;
      this.display = {themeId: ScreenThemeHelper.getTheme(this.state.gameState?.themeId).id};
      if (isSnapshot(custom)) {
        const media = StorageApiHelper.getGameMediaPath(this.ref.location.gamesPath, this.ref.gameName);
        this.display = {themeId: custom.design.base, custom, mediaRoot: media + '/' + THEME_MEDIA_FOLDER};
      }
    }
    if (this.destroyed) { return; }
    this.initTeams();
    await this.findMissingMedia();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.game.setTeamRegistration(false);
    this.subscriptions.unsubscribe();
    clearTimeout(this.hintTimer);
    this.rows.forEach(row => clearTimeout(row.flash));
    this.previewSubscription.unsubscribe();
    this.formSubscription?.unsubscribe();
    // the screens no longer show teams that may not play; a game that was set up shows its own (the server ignores this then)
    this.game.previewTeams([]);
  }

  /**
   * The teams the screens show while they wait: the active ones with a name, as they are entered
   */
  private sendPreview(): void {
    const teams: IPreviewTeam[] = this.rows
      .filter(row => this.isActive(row))
      .map(row => ({
        name: (this.teamsFormGroup.get(row.controlName).value ?? '').toString().trim(),
        color: this.getColor(row),
        ...(row.controlName === this.editingControlName ? {editing: true} : {})
      }))
      .filter(team => team.name !== '');
    // Opening a new setup alone must not replace the previous event branding on the screens.
    this.game.previewTeams(teams, this.hasChosenTheme || this.isContinuing() ? this.display : undefined);
  }

  /**
   * The team whose name is being edited (its field has the focus), or null; the screens highlight it
   */
  public setEditingRow(row: {controlName: string} | null): void {
    const controlName = row?.controlName ?? null;
    if (controlName !== this.editingControlName) {
      this.editingControlName = controlName;
      this.previewChanged.next();
    }
  }

  private watchTeamsForm(): void {
    this.formSubscription?.unsubscribe();
    // also when a team is switched on or off, which changes the form's value
    this.formSubscription = this.teamsFormGroup.valueChanges.subscribe(() => this.previewChanged.next());
  }

  private async findMissingMedia(): Promise<void> {
    let tree: IDirectoryTree;
    try {
      tree = await this.storage.getGameMediaTree(this.ref);
    } catch (e) {
      this.mediaCheckError = StorageService.getErrorMessage(e);
      return;
    }
    const existing = new Set<string>();
    const collect = (node: IDirectoryTree) => {
      existing.add(node.path);
      node.children?.forEach(collect);
    };
    collect(tree);
    this.missingMedia = MediaHelper.findMissingMedia(Rounds.assigned(this.definition.rounds), existing);
  }

  public getMissingQuestionNumbers(): string {
    return [...new Set(this.missingMedia.map(media => this.mediaLabel(media.questionNumber)))].join(', ');
  }

  public chooseTheme(theme: IDisplayTheme): void {
    this.display = theme;
    this.hasChosenTheme = true;
    this.sendPreview();
  }

  public isContinuing(): boolean {
    return this.state != null;
  }

  private initTeams(): void {
    // a continued game is played with the buzzers it was played with, also when they haven't turned up yet
    const savedTeam = this.state?.teams?.[0];
    if (!this.game.hasAnalogBuzzers()) {
      // a box without analog buzzers has the wireless ones only; a game played with analog ones loses its teams
      this.buzzerType = 'udp';
      this.buzzerTypeFixed = true;
    } else if (savedTeam != null) {
      this.buzzerType = BuzzerHelper.getType(savedTeam.buzzerId);
      this.buzzerTypeFixed = true;
    }
    this.updateTeams(this.game.getAvailableBuzzers());
    this.subscriptions.add(this.game.observeAvailableBuzzers().subscribe(buzzers => this.updateTeams(buzzers)));
    this.subscriptions.add(this.game.teamPresses.subscribe(press => this.join(press)));
    this.subscriptions.add(this.game.setupFailed.subscribe(() => this.reopen(true)));
    this.game.setTeamRegistration(true);
  }

  private join(press: ITeamBuzzersPressed): void {
    if (this.starting) { return; }
    if (press.buzzerType !== this.buzzerType) {
      this.wrongType = true;
      clearTimeout(this.hintTimer);
      this.hintTimer = setTimeout(() => this.wrongType = false, 2500);
      return;
    }
    let first: ITeamRow;
    for (const id of press.buzzerIds) {
      const row = this.rows.find(r => r.buzzer.id === id);
      if (!row) { continue; }
      clearTimeout(row.flash);
      row.flash = setTimeout(() => row.flash = undefined, 1200);
      if (!row.excluded && !this.isActive(row)) {
        this.setActive(row, true);
        first ??= row;
      }
    }
    // Reactive forms enable the existing input synchronously. Never queue a focus change past a dialog.
    if (first && !this.editingControlName && !document.activeElement?.matches('.state-name input, .team-name input')
        && !this.dialog?.openDialogs?.length) {
      const input = this.teamInputs?.get(this.rows.indexOf(first))?.nativeElement;
      input?.focus();
      input?.select();
    }
  }

  public finishName(event: Event, row: ITeamRow): void {
    event.preventDefault();
    const control = this.teamsFormGroup.get(row.controlName);
    control.markAsTouched();
    if (control.valid && !this.hasDuplicateName(row)) {
      (event.target as HTMLInputElement).blur();
    }
  }

  /**
   * Whether the master can choose the wireless buzzers: once one was found, or for a game that was played with them;
   * never on a box without analog buzzers, which has nothing else to choose
   */
  public canChooseBuzzerType(): boolean {
    if (!this.game.hasAnalogBuzzers()) {
      return false;
    }
    return this.buzzerType === 'udp' || this.game.getAvailableBuzzers().some(buzzer => BuzzerHelper.isUdpBuzzerId(buzzer.id));
  }

  public chooseBuzzerType(type: IBuzzer['type']): void {
    this.buzzerTypeFixed = true;
    if (type === this.buzzerType) {
      return;
    }
    this.wrongType = false;
    this.buzzerType = type;
    this.clearRows();
    this.updateTeams(this.game.getAvailableBuzzers());
  }

  /**
   * The continued game was played with the other kind of buzzers, so its teams don't play on
   */
  public dropsSavedTeams(): boolean {
    const savedTeam = this.state?.teams?.[0];
    return savedTeam != null && BuzzerHelper.getType(savedTeam.buzzerId) !== this.buzzerType;
  }

  private draftKey(buzzer: IBuzzer, index: number): string {
    return BuzzerHelper.isUdpBuzzerId(buzzer.id) ? buzzer.id : 'port:' + index;
  }

  private clearRows(): void {
    for (const row of this.rows) {
      clearTimeout(row.flash);
      const control = this.teamsFormGroup.get(row.controlName) as UntypedFormControl;
      this.teamsFormGroup.removeControl(row.controlName);
      this.drafts.set(this.draftKey(row.buzzer, row.buzzerIndex), {control, defaultName: row.defaultName, excluded: row.excluded});
    }
    this.editingControlName = null;
    this.rows = [];
    this.teamsFormGroup = new UntypedFormGroup({}, {validators: TeamHelper.distinctNamesValidator});
    this.watchTeamsForm();
    this.previewChanged.next();
  }

  /**
   * Puts the teams on the buzzers of the chosen kind, and again whenever these change: a UDP buzzer found later gets a
   * row, and in a continued game its team. The rows that are there keep what was entered.
   */
  private updateTeams(buzzers: IBuzzer[]): void {
    // a new game is played with the wireless buzzers once one of them is online, unless the teams were changed already
    if (!this.buzzerTypeFixed && !this.teamsFormGroup.dirty && this.buzzerType === 'serial'
      && buzzers.some(buzzer => BuzzerHelper.isUdpBuzzerId(buzzer.id) && buzzer.online !== false)) {
      this.buzzerType = 'udp';
      this.clearRows();
    }
    const mapped = this.game.mapTeamsToBuzzers(this.state?.teams ?? [], this.state?.gameState);
    this.mappedGameState = mapped.gameState;
    // a restarted server has new IDs for the buzzers of the box, and may have found the UDP buzzers in another order
    if (this.rows.some(row => buzzers[row.buzzerIndex]?.id !== row.buzzer.id)) {
      this.clearRows();
    }
    buzzers.forEach((buzzer, buzzerIndex) => {
      if (BuzzerHelper.getType(buzzer.id) !== this.buzzerType) {
        return;
      }
      const team = mapped.teams.find(t => t.buzzerIndex === buzzerIndex);
      let row = this.rows.find(r => r.buzzerIndex === buzzerIndex);
      if (row == null) {
        const key = this.draftKey(buzzer, buzzerIndex);
        const draft = this.drafts.get(key);
        this.drafts.delete(key);
        row = {buzzer, buzzerIndex, team, controlName: 'buzzer' + buzzerIndex,
          defaultName: draft?.defaultName, excluded: draft?.excluded};
        this.rows.push(row);
        const control = draft?.control ?? new UntypedFormControl(
          {value: team?.name ?? '', disabled: !team}, [Validators.required, Validators.pattern(/\S/)]);
        this.teamsFormGroup.addControl(row.controlName, control);
      } else if (row.team == null && team != null) {
        // the buzzer of a team of the continued game turned up
        const control = this.teamsFormGroup.get(row.controlName);
        control.setValue(team.name);
        control.enable();
      }
      row.buzzer = buzzer;
      row.team = team;
    });
    this.updateDefaultNames();
    // a buzzer's color may have changed, or a row was added
    this.previewChanged.next();
  }

  /**
   * New teams are named after their buzzer's color, also when it turns up or changes later, as long as the name wasn't
   * changed by hand
   */
  private updateDefaultNames(): void {
    // a new team's name is none of the names the teams that are there have, also the ones further down
    const taken: string[] = this.rows.filter(row => row.team != null).map(row => row.team.name);
    this.rows.forEach((row, position) => {
      if (row.team != null) {
        return;
      }
      const name = TeamHelper.makeDefaultName(row.buzzer, position, taken);
      taken.push(name);
      const control = this.teamsFormGroup.get(row.controlName);
      if (row.defaultName == null || control.value === row.defaultName) {
        control.setValue(name);
      }
      row.defaultName = name;
    });
  }

  /**
   * Whether another team that plays has the same name, see TeamHelper.distinctNamesValidator
   */
  public hasDuplicateName(row: ITeamRow): boolean {
    return TeamHelper.hasDuplicateName(this.teamsFormGroup.get(row.controlName));
  }

  public isActive(row: ITeamRow): boolean {
    return this.teamsFormGroup.get(row.controlName).enabled;
  }

  public setActive(row: ITeamRow, active: boolean): void {
    const control = this.teamsFormGroup.get(row.controlName);
    this.buzzerTypeFixed = true;
    row.excluded = !active;
    control.markAsDirty();
    if (active) {
      control.enable();
    } else {
      control.disable();
    }
  }

  /**
   * The color the team on this buzzer has on the screens
   */
  public getColor(row: ITeamRow): string {
    return TeamColorHelper.getBuzzerColor(row.buzzer, row.buzzerIndex);
  }

  public hasCaseColor(row: ITeamRow): boolean {
    return row.buzzer.type === 'udp' && !!row.buzzer.color;
  }

  /**
   * The names of the active teams that share their color with another one, as wireless buzzers in cases of the same
   * color do; on the screens they only differ by their names
   */
  public getTeamsWithSameColor(): string[] {
    const active = this.rows.filter(row => this.isActive(row));
    return active
      .filter(row => active.some(other => other !== row && this.getColor(other) === this.getColor(row)))
      .map(row => this.teamsFormGroup.get(row.controlName).value);
  }

  public getActiveCount(): number {
    return this.rows.filter(row => this.isActive(row)).length;
  }

  public losesPoints(row: ITeamRow): boolean {
    return row.team != null && !this.isActive(row) && (row.team.points ?? 0) !== 0;
  }

  public formatPoints(points: number): string {
    return tn('common.points', points);
  }

  public getBuzzerName(buzzer: IBuzzer): string {
    return BuzzerNameHelper.getName(buzzer, this.game.getAvailableBuzzers());
  }

  public getLocationText(): string {
    return StorageService.getLocationText(this.ref.location);
  }

  get reserveCount(): number {
    return this.definition?.rounds ? Rounds.reserveCount(this.definition.rounds) : 0;
  }

  get assignedCount(): number {
    return this.definition?.rounds ? Rounds.count(this.definition.rounds) : this.definition?.questions?.length ?? 0;
  }

  oneTry = true;
  get poolCount(): number { return this.definition?.rounds ? Rounds.poolCount(this.definition.rounds) : 0; }

  mediaLabel(number: number): string {
    let index = number - 1;
    for (const {round, tile, questions, reserve} of Rounds.groups(this.definition.rounds)) {
      if (reserve) { continue; }
      if (index < questions.length) {
        if (round.mode === 'jeopardy' && tile) {
          return [round.name, round.categories.find(c => c.id === tile.categoryId).name,
            round.levels.find(l => l.id === tile.levelId).value].join(' · ');
        }
        break;
      }
      index -= questions.length;
    }
    return String(number);
  }

  get activeRound(): IRound {
    const rounds = this.definition.rounds as IRound[];
    return rounds.find(r => r.id === this.state?.gameState?.currentRoundId) ?? rounds[0];
  }

  public getProgress(): string {
    const questionCount = this.state ? Rounds.count([this.activeRound]) : this.assignedCount;
    if (this.state == null) {
      return tn('prepare.progress.new', questionCount);
    }
    const current = Math.min((this.state.gameState?.currentQuestionNumber ?? 0) + 1, questionCount);
    if (this.state.gameState.phase === 'intermission') { return this.activeRound.name + ' · ' + t('rounds.pause'); }
    const board = boardProgress(this.state.gameState);
    if (board) { return this.activeRound.name + ' · ' + t('board.used', {count: board.usedTileIds.length, total: questionCount}); }
    return (this.definition.rounds.length > 1 ? this.activeRound.name + ' · ' : '') + t(this.state.finished ? 'prepare.progress.finished' : 'prepare.progress.continue', {current, total: questionCount});
  }

  public canStart(): boolean {
    return this.definition != null && this.assignedCount > 0 && (!this.definition.rounds || !Rounds.startBlock(this.definition.rounds)) && this.teamsFormGroup.valid
      && this.getActiveCount() >= this.MIN_TEAMS && (this.isContinuing() || this.stateName.valid && !!this.getStateName())
      && !this.starting && !this.picker?.busy;
  }

  private getStateName(): string {
    return StorageApiHelper.sanitizeName(this.stateName.value ?? '');
  }

  public async start(allowMissing = false): Promise<void> {
    if (!this.canStart()) { return; }
    this.starting = true;
    this.startFailed = false;
    this.game.setTeamRegistration(false);
    const teams: ITeam[] = this.rows
      .filter(row => this.isActive(row))
      .map(row => ({
        name: this.teamsFormGroup.get(row.controlName).value.toString().trim(),
        buzzerId: row.buzzer.id,
        teamId: row.buzzer.id,
        buzzerIndex: row.buzzerIndex,
        points: row.team?.points ?? 0
      }));
    let gameState: IGameState | undefined;
    if (this.mappedGameState != null) {
      const teamIds = teams.map(team => team.teamId);
      const lastQuestion = Math.max(0, Rounds.count([this.activeRound]) - 1);
      gameState = {
        ...this.mappedGameState,
        currentQuestionNumber: Math.min(this.mappedGameState.currentQuestionNumber ?? 0, lastQuestion),
        markedTeamIds: (this.mappedGameState.markedTeamIds ?? []).filter(id => teamIds.includes(id)),
        lockedOutTeamIds: (this.mappedGameState.lockedOutTeamIds ?? []).filter(id => teamIds.includes(id)),
        gradedTeamId: teamIds.includes(this.mappedGameState.gradedTeamId) ? this.mappedGameState.gradedTeamId : undefined
      };
    }
    try {
      if (!await this.confirmMissingMedia() || this.destroyed) {
        this.reopen();
        return;
      }
      const custom = await this.picker.prepare(allowMissing);
      if (custom === false || this.destroyed) {
        this.reopen();
        return;
      }
      // the questions without their own config start as the game's defaults for their media say
      const mediaBase = StorageService.getGameMediaUrl(this.ref, '') + '/';
      const rounds = Rounds.playable(this.definition, mediaBase);
      const active = rounds.find(r => r.id === this.activeRound.id);
      const questions = active.mode === 'classic' ? active.questions : [];
      await this.game.setupStoredGame(teams, questions, gameState, {
        locationId: this.ref.location.id,
        gameName: this.ref.gameName,
        gameVersion: this.definition.version,
        stateName: this.isContinuing() ? this.navigation.stateName : this.getStateName()
      }, !this.isContinuing(), this.display.themeId, this.definition.scoring, custom, rounds, mediaBase, this.oneTry);
      ScreenThemeHelper.rememberChosen(this.display.themeId);
      // the server's answer takes the master to the start of the game
    } catch {
      this.reopen(true);
    }
  }

  private reopen(failed = false): void {
    if (!this.starting || this.destroyed) { return; }
    this.starting = false;
    this.startFailed = failed;
    this.game.setTeamRegistration(true);
  }

  /**
   * Whether to start although media are missing; the screens would show nothing for them
   */
  private async confirmMissingMedia(): Promise<boolean> {
    if (this.missingMedia.length === 0) {
      return true;
    }
    return this.dialog.open<DialogConfirmComponent, IDialogConfirmData, boolean>(DialogConfirmComponent, {
      data: {
        title: t('common.mediaMissing'),
        message: tn('prepare.confirmMissing', this.missingMedia.length, {questions: this.getMissingQuestionNumbers()}),
        confirmText: t('prepare.confirmMissing.confirm')
      }
    }).afterClosed().toPromise().then(result => !!result);
  }
}
