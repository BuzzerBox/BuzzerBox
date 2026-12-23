import {v4 as uuid} from 'uuid';
import {RoundEditor} from './round-editor';
import {IDirectoryTree, IQuestionGroup, IRound, ITile, Rounds, IStoredQuestion} from '../../../../../shared/shared';
import {t, tn} from '../../i18n/i18n';
import {Component, HostListener, OnInit, ViewChild} from '@angular/core';
import {Router} from '@angular/router';
import {CdkDragDrop, moveItemInArray} from '@angular/cdk/drag-drop';
import {AbstractControl, UntypedFormControl, UntypedFormGroup, ValidationErrors, ValidatorFn, Validators} from '@angular/forms';
import {GameService} from '../../services/game.service';
import {MatStepper} from '@angular/material/stepper';
import {IQuestion, IAnswer, IMediaQuestionDefaults, IMediaQuestionState, IScoring, IStorageLocation, MediaHelper, ScoringHelper, StorageApiHelper, TDoubleAnswerScoring, TMediaKind, TWrongAnswerScoring} from '../../../../../shared/shared';
import {MatSnackBar} from '@angular/material/snack-bar';
import {IMediaSelection} from '../interfaces/IMediaSelection';
import {IGameRef, StorageService} from '../../services/storage.service';
import {MatDialog} from '@angular/material/dialog';
import {DialogCopyQuestionsComponent, IDialogCopyQuestionsData, TDialogCopyQuestionsResult} from '../dialog-copy-questions/dialog-copy-questions.component';
import {IEditorNavigationState, INewGameNavigationState, IPrepareNavigationState} from '../game-navigation';
import {baseUrlMaster, pathsMaster} from '../paths-master';

/**
 * The editor of a game: its name and where it is stored, and its questions. Saving adds a new version of the game;
 * the teams are chosen when it is played.
 */
@Component({
    selector: 'app-setup',
    templateUrl: './setup.component.html',
    styleUrls: ['./setup.component.css'],
    standalone: false
})
export class SetupComponent implements OnInit {
  readonly editor = new RoundEditor();
  dirty = false;
  private initialBlank?: string;
  missing: {group: IQuestionGroup, index: number, path: string}[] = [];
  mediaWarning = '';
  private checkRevision = 0;

  async checkMedia(): Promise<void> {
    const revision = ++this.checkRevision;
    this.missing = [];
    this.mediaWarning = '';
    if (!this.ref || !Rounds.all(this.editor.rounds).some(q => q.mediaDetails)) { return; }
    try {
      const tree = await this.storage.getGameMediaTree(this.ref);
      if (revision !== this.checkRevision) { return; }
      const paths = new Set<string>();
      const visit = (node: IDirectoryTree) => {
        paths.add(node.path);
        node.children?.forEach(visit);
      };
      visit(tree);
      this.missing = this.editor.groups.flatMap(group => MediaHelper.findMissingMedia(group.questions, paths)
        .map(item => ({group, index: item.questionNumber - 1, path: item.path})));
    } catch (e) {
      if (revision === this.checkRevision) { this.mediaWarning = StorageService.getErrorMessage(e); }
    }
  }

  @HostListener('window:beforeunload', ['$event'])
  warnOnReload(event: BeforeUnloadEvent): void {
    if (this.dirty) { event.preventDefault(); event.returnValue = true; }
  }

  canLeave(): boolean {
    return !this.saving && (!this.dirty || window.confirm(t('rounds.leave')));
  }

  private flush(): void {
    const group = this.editor.group;
    if (!group || !this.questionsFormGroup) { return; }
    const questions = this.buildSetupQuestionsObject().filter(q => q.id !== this.initialBlank ||
      q.text || q.solution || q.notes || q.points || q.mediaDetails || q.answers.some(a => a.text || a.isCorrect));
    group.questions.splice(0, group.questions.length, ...questions);
  }

  private renderGroup(): void {
    this.initQuestionsFormControls(this.editor.group?.questions ?? []);
  }

  openGroup(round: IRound, tile?: ITile, reserve = false): void {
    this.flush();
    this.editor.open(round, tile, reserve);
    this.renderGroup();
  }

  showIssue(group: IQuestionGroup, index: number): void {
    this.openGroup(group.round, group.tile, group.reserve);
    this.step = Math.max(index, 0);
    this.stepper.selectedIndex = 1;
  }

  closePool(): void {
    const tile = this.editor.group?.tile;
    this.openGroup(this.editor.round);
    if (tile) { document.getElementById('tile-' + tile.id)?.focus(); }
  }

  addRound(board: boolean): void {
    this.flush();
    this.editor.add(board);
    this.renderGroup();
    this.onQuestionsChanged();
  }

  changeRound(remove: boolean): void {
    this.flush();
    const count = Rounds.all([this.editor.round]).length;
    if ((remove || count) && !window.confirm(t(remove ? 'rounds.deleteConfirm' : 'rounds.switchConfirm', {count}))) { return; }
    if (remove) { this.editor.remove(); } else { this.editor.switchMode(); }
    this.renderGroup();
    this.onQuestionsChanged();
  }

  reorderRound(delta: number): void {
    const index = this.editor.rounds.indexOf(this.editor.round);
    moveItemInArray(this.editor.rounds, index, index + delta);
    this.onQuestionsChanged();
  }

  updateAxis(axis: 'categories' | 'levels', index?: number, delta = 0): void {
    this.flush();
    const board = this.editor.board;
    if (index != null && !delta) {
      const id = board[axis][index].id;
      const count = board.tiles.filter(tile => [tile.levelId, tile.categoryId].includes(id))
        .reduce((n, tile) => n + tile.questions.length, 0);
      if (count && !window.confirm(t('rounds.axisConfirm', {count}))) { return; }
    }
    const previous = this.editor.group;
    this.editor.changeAxis(axis, index, delta);
    if (previous !== this.editor.group) { this.renderGroup(); }
    this.onQuestionsChanged();
  }

  roundSummary(round: IRound): string {
    const count = Rounds.assigned([round]).length;
    const errors = this.editor.issues.filter(issue => issue.group.round === round).length;
    return tn('games.questionCount', count) + (errors ? ' · ' + t('rounds.errors', {count: errors}) : '')
      + (round.unassignedQuestions.length ? ' · ' + t('rounds.reserve') + ' ' + round.unassignedQuestions.length : '');
  }

  tileErrors(tile: ITile): number {
    return tile.questions.filter(q => Rounds.problem(q, true)).length;
  }

  isComplete(name: string): boolean {
    const form = this.getQuestionFormGroup(name);
    return form.valid && !!form.get('text').value?.trim() &&
      (!this.editor.group.tile || form.get('answersVisible').value || !!form.get('solution').value?.trim());
  }

  selectQuestion(name: string, selected: boolean): void {
    const id = this.getQuestionFormGroup(name).get('id').value;
    if (selected) { this.editor.selected.add(id); } else { this.editor.selected.delete(id); }
  }

  transfer(destination: number, copy: boolean): void {
    this.flush();
    if (!this.editor.transfer(this.editor.groups[destination], copy)) {
      this.snackBar.open(t('rounds.transferError'), t('common.ok'));
      return;
    }
    this.renderGroup();
    this.onQuestionsChanged();
  }

  moveQuestion(index: number, delta: number): void {
    this.dropQuestion({previousIndex: index, currentIndex: index + delta} as CdkDragDrop<string[]>);
  }

  get canSave(): boolean {
    return !this.saving && !this.editor.structuralError && !this.editor.issues.some(issue =>
      issue.group.round.mode === 'classic' && issue.index >= 0);
  }

  public readonly ANSWER_FORM_GROUP_BASE_NAME = 'answer';

  @ViewChild('questionForm') questionForm;
  @ViewChild(MatStepper) stepper: MatStepper;
  // the editor is opened from the game manager, which it goes back to
  public readonly managerUrl = '/' + baseUrlMaster + pathsMaster.storage;

  // the game that is edited; null until a new game was created
  public ref: IGameRef = null;
  // the version the questions were loaded from, null for a new game
  public loadedVersion: number = null;
  // to tell when an older version is the base
  public latestVersion: number = null;
  // whether the version being edited is a draft, which saving overwrites, see IGameDefinition.playedAt
  public loadedIsDraft = false;
  public loading = false;
  public loadError: string = null;
  // for a new game
  public newGameName = new UntypedFormControl('', Validators.required);
  public newGameLocation: IStorageLocation = null;
  public createError: string = null;
  public creating = false;
  // after saving
  public savedVersion: number = null;
  public saving = false;
  public saveError: string = null;

  public questionsFormGroup: UntypedFormGroup;
  public questionFormGroupNames: string[];
  // a question's own config, undefined for the questions that start as the game's media defaults say
  public questionInitialConfig: IMediaQuestionState[];
  // how the media questions of the game start, for each kind of media
  public mediaDefaults: IMediaQuestionDefaults = MediaHelper.completeMediaDefaults(undefined);
  // how the answers of this game are scored
  public scoring: IScoring = {...ScoringHelper.NEW_GAME_SCORING};
  // what the loaded version had, which is saved again as it was (also nothing) while the scoring is the same
  private versionScoring: Partial<IScoring> | undefined;
  // the extensions' data of the loaded version, which the editor doesn't change, see IGameDefinition.ext
  private versionExt: Record<string, unknown> | undefined;
  // a new game has no version and saves its scoring, see ScoringHelper.NEW_GAME_SCORING
  private isVersionLoaded = false;
  public readonly mediaKinds = MediaHelper.MEDIA_KINDS;
  // keys of texts
  public readonly mediaKindLabels: Record<TMediaKind, string> = {image: 'mediaKinds.image', playable: 'mediaKinds.playable', slideshow: 'mediaKinds.slideshow'};
  public readonly mediaKindIcons: Record<TMediaKind, string> = {image: 'image', playable: 'movie', slideshow: 'burst_mode'};
  // a question has 2 to 4 answer options; the form always holds 4, of which the first answerCount are used
  public static readonly MIN_ANSWERS = 2;
  public static readonly MAX_ANSWERS = 4;
  public readonly answerIndexes = [0, 1, 2, 3];

  step = 0;

  private readonly navigation: IEditorNavigationState | null;
  // where a new game goes first, the location chosen in the game manager
  public readonly newGameLocationId: string | null;

  constructor(private game: GameService, private storage: StorageService, private snackBar: MatSnackBar, private router: Router,
              private dialog: MatDialog) {
    game.useAsMaster();
    this.navigation = (history.state as IEditorNavigationState)?.gameName ? history.state : null;
    this.newGameLocationId = (history.state as INewGameNavigationState)?.newGameLocationId ?? null;
  }

  async ngOnInit(): Promise<void> {
    this.initQuestionsFormControls();
    if (this.navigation != null) {
      await this.loadGame(this.navigation);
    }
  }

  public isNewGame(): boolean {
    return this.navigation == null;
  }

  private async loadGame(navigation: IEditorNavigationState): Promise<void> {
    this.loading = true;
    try {
      const location = await this.storage.getLocation(navigation.locationId);
      if (location == null) {
        throw new Error(t('storage.error.locationGone'));
      }
      const ref: IGameRef = {location, gameName: navigation.gameName};
      const info = await this.storage.getGame(ref);
      if (info == null) {
        throw new Error(t('setup.error.gameGone', {game: navigation.gameName}));
      }
      const baseVersion = navigation.baseVersion ?? info.latestVersion;
      if (baseVersion != null) {
        if (!info.versions.some(version => version.version === baseVersion)) {
          throw new Error(t('setup.error.versionGone', {version: baseVersion, game: navigation.gameName}));
        }
        const definition = await this.storage.getVersion(ref, baseVersion);
        this.loadedVersion = definition.version;
        this.latestVersion = info.latestVersion;
        this.loadedIsDraft = !!info.versions.find(version => version.version === definition.version)?.isDraft;
        this.initMediaDefaults(Rounds.all(definition.rounds), definition.mediaDefaults);
        this.scoring = ScoringHelper.complete(definition.scoring);
        this.versionScoring = definition.scoring;
        this.versionExt = definition.ext;
        this.isVersionLoaded = true;
        this.editor.rounds = definition.rounds;
        this.editor.open(definition.rounds[0]);
        this.renderGroup();
      }
      this.ref = ref;
      // continue with the questions
      setTimeout(() => this.stepper?.next());
    } catch (e) {
      this.loadError = StorageService.getErrorMessage(e);
    } finally {
      this.loading = false;
    }
  }

  public getSanitizedNewGameName(): string {
    return StorageApiHelper.sanitizeName(this.newGameName.value ?? '');
  }

  /**
   * Creates the folder of a new game, so media can be added to it right away
   */
  public async createGame(): Promise<void> {
    const name = this.getSanitizedNewGameName();
    if (!name || this.newGameLocation == null || this.creating) {
      return;
    }
    this.creating = true;
    this.createError = null;
    const ref: IGameRef = {location: this.newGameLocation, gameName: name};
    try {
      await this.storage.createGame(ref);
      this.ref = ref;
      this.newGameName.disable();
      setTimeout(() => this.stepper?.next());
    } catch (e) {
      this.createError = StorageService.isConflict(e)
        ? t('setup.error.exists', {location: this.getLocationText(this.newGameLocation), name})
        : StorageService.getErrorMessage(e);
    } finally {
      this.creating = false;
    }
  }

  public getLocationText(location: IStorageLocation): string {
    return StorageService.getLocationText(location);
  }

  /**
   * Versions saved before games had media defaults have a config in every media question. Those that are the same as
   * the built-in default start following the game's defaults; the others stay their own.
   */
  private initMediaDefaults(questions: IQuestion[], mediaDefaults: Partial<IMediaQuestionDefaults> | undefined): void {
    this.mediaDefaults = MediaHelper.completeMediaDefaults(mediaDefaults);
    if (mediaDefaults != null) {
      return;
    }
    const builtIn = MediaHelper.getDefaultInitialConfig();
    questions.forEach(question => {
      if (MediaHelper.isSameInitialConfig(question.initialConfig, builtIn)) {
        delete question.initialConfig;
      }
    });
  }

  private initQuestionsFormControls(importedQuestions: IQuestion[] | null = null): void {
    this.questionsFormGroup = new UntypedFormGroup({});
    this.questionFormGroupNames = [];
    this.questionInitialConfig = [];
    if (importedQuestions == null) {
      this.addQuestionToFormGroup(false);
      this.initialBlank = this.getQuestionFormGroup('question0').get('id').value;
      return;
    }
    importedQuestions.forEach(q => this.appendQuestion(q));
    this.setStep(0);
  }

  /**
   * Adds a question of a version, or one copied from another game, after the others
   */
  private appendQuestion(q: IQuestion): void {
    const fgn = 'question' + this.questionFormGroupNames.length;
    this.questionFormGroupNames.push(fgn);
    this.questionInitialConfig.push(q.initialConfig);

    const showAnswers = !!q.show;
    // setups saved before answers were kept filled answers of questions without answer options with placeholders
    const answers: IAnswer[] = (q.answers ?? []).map(a => !showAnswers && a.text === 'bla' && a.isCorrect ? {text: '', isCorrect: false} : a);
    const answersValue: Record<string, IAnswer> = {};
    answers.slice(0, SetupComponent.MAX_ANSWERS).forEach((a, j) => answersValue[this.ANSWER_FORM_GROUP_BASE_NAME + j] = {text: a.text, isCorrect: !!a.isCorrect});
    const answerCount = Math.min(SetupComponent.MAX_ANSWERS, Math.max(SetupComponent.MIN_ANSWERS, answers.length));

    // built like a new question so the imported one gets the same validators
    const questionFormGroup = this.createQuestionFormGroup();
    questionFormGroup.patchValue({
      id: q.id ?? uuid(),
      origin: (q as IStoredQuestion).origin,
      solution: q.solution ?? '',
      text: q.text,
      mediaSrc: q.mediaDetails?.fileSrc ?? '',
      slides: q.mediaDetails?.slides ?? null,
      answers: answersValue,
      answerCount,
      answersVisible: showAnswers,
      notes: q.notes ?? '',
      points: GameService.getQuestionPoints(q)
    });
    this.questionsFormGroup.setControl(fgn, questionFormGroup);
    this.applyShowAnswersState(fgn, showAnswers);
  }

  /**
   * Picks questions of another game and adds them, with their media copied into this game's media
   */
  public openCopyQuestionsDialog(): void {
    if (this.ref == null) {
      return;
    }
    this.dialog.open<DialogCopyQuestionsComponent, IDialogCopyQuestionsData, TDialogCopyQuestionsResult>(DialogCopyQuestionsComponent, {
      data: {game: this.ref, requireComplete: this.editor.round.mode === 'classic' && !this.editor.group.reserve},
      width: '800px'
    }).afterClosed().subscribe(questions => {
      if (questions?.length) {
        this.addCopiedQuestions(questions);
      }
    });
  }

  /**
   * The empty question a new game starts with makes way for them
   */
  public addCopiedQuestions(questions: IQuestion[]): void {
    const onlyQuestion = this.questionFormGroupNames.length === 1 ? this.getQuestionFormGroup(this.questionFormGroupNames[0]) : null;
    if (onlyQuestion != null && onlyQuestion.get('id').value === this.initialBlank && !onlyQuestion.dirty && !onlyQuestion.get('mediaSrc').value) {
      this.questionsFormGroup.removeControl(this.questionFormGroupNames[0]);
      this.questionFormGroupNames = [];
      this.questionInitialConfig = [];
    }
    const first = this.questionFormGroupNames.length;
    questions.forEach(q => this.appendQuestion(q));
    this.setStep(first);
    this.onQuestionsChanged();
    this.snackBar.open(tn('copyQuestions.added', questions.length), t('common.ok'), {duration: 4000});
  }

  public removeQuestion(index: number, event: MouseEvent): void {
    event.stopPropagation();
    const origin = this.editor.group;
    const deletedControl = this.questionsFormGroup.get(this.questionFormGroupNames[index]) as UntypedFormGroup;
    const deletedInitialConfig = this.questionInitialConfig[index];
    this.questionInitialConfig = this.questionInitialConfig.filter((_, i) => i !== index);
    const remainingNames = this.questionFormGroupNames.filter((_, i) => i !== index);
    const newGroup = new UntypedFormGroup({});
    const newNames: string[] = [];
    for (let i = 0; i < remainingNames.length; i++) {
      const newName = 'question' + i;
      newNames.push(newName);
      newGroup.addControl(newName, this.questionsFormGroup.get(remainingNames[i]) as UntypedFormGroup);
    }
    this.questionFormGroupNames = newNames;
    this.questionsFormGroup = newGroup;
    if (index < this.step) {
      this.step--;
    }
    if (this.step >= this.questionFormGroupNames.length) {
      this.step = Math.max(0, this.questionFormGroupNames.length - 1);
    }

    this.editor.selected.delete(deletedControl.get('id').value);
    this.onQuestionsChanged();
    const snackBarRef = this.snackBar.open(t('setup.question.deleted', {number: index + 1}), t('setup.question.undo'), { duration: 5000 });
    snackBarRef.onAction().subscribe(() => {
      if (!this.editor.groups.some(g => g.questions === origin.questions)) { return; }
      this.flush();
      if (this.editor.group?.questions !== origin.questions) {
        this.editor.open(origin.round, origin.tile, origin.reserve);
        this.renderGroup();
      }
      const last = this.questionFormGroupNames.length;
      const key = 'question' + last;
      this.questionFormGroupNames.push(key);
      this.questionsFormGroup.setControl(key, deletedControl);
      this.questionInitialConfig.push(deletedInitialConfig);
      this.moveQuestion(last, Math.min(last, index) - last);
      this.onQuestionsChanged();
    });
  }

  public dropQuestion(event: CdkDragDrop<string[]>): void {
    if (event.previousIndex === event.currentIndex) {
      return;
    }
    moveItemInArray(this.questionFormGroupNames, event.previousIndex, event.currentIndex);
    moveItemInArray(this.questionInitialConfig, event.previousIndex, event.currentIndex);
    const newGroup = new UntypedFormGroup({});
    const newNames: string[] = [];
    for (let i = 0; i < this.questionFormGroupNames.length; i++) {
      const newName = 'question' + i;
      const control = this.questionsFormGroup.get(this.questionFormGroupNames[i]) as UntypedFormGroup;
      newNames.push(newName);
      newGroup.addControl(newName, control);
    }
    this.questionFormGroupNames = newNames;
    this.questionsFormGroup = newGroup;
    this.step = event.currentIndex;
    this.onQuestionsChanged();
  }

  public addQuestionToFormGroup(changed = true): void {
    const qfc: UntypedFormGroup = this.createQuestionFormGroup();
    const formGroupName: string = 'question' + this.questionFormGroupNames.length;
    this.questionFormGroupNames.push(formGroupName);
    this.questionInitialConfig.push(undefined);
    this.questionsFormGroup.addControl(formGroupName, qfc);
    this.setStep(this.questionFormGroupNames.length - 1);
    if (changed) { this.onQuestionsChanged(); }
  }

  private createQuestionFormGroup(): UntypedFormGroup {
    return new UntypedFormGroup({
      text: new UntypedFormControl(null, Validators.required),
      id: new UntypedFormControl(uuid()),
      origin: new UntypedFormControl(null),
      solution: new UntypedFormControl(''),
      // relative to the game's media folder
      mediaSrc: new UntypedFormControl(''),
      // only for slideshows: the images, mediaSrc is then the folder
      slides: new UntypedFormControl(null),
      answers: new UntypedFormGroup({
        answer0: this.createFormGroupForAnswer(),
        answer1: this.createFormGroupForAnswer(),
        answer2: this.createFormGroupForAnswer(),
        answer3: this.createFormGroupForAnswer()
      }, {validators: this.atLeastOneCorrectAnswer()}),
      // how many of the answers are used, see MIN_ANSWERS
      answerCount: new UntypedFormControl(SetupComponent.MAX_ANSWERS),
      answersVisible: new UntypedFormControl(true),
      notes: new UntypedFormControl(''),
      // whole points, at least 1
      points: new UntypedFormControl(1, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)])
    });
  }

  private createFormGroupForAnswer(): UntypedFormGroup {
    return new UntypedFormGroup({
      text: new UntypedFormControl(null, Validators.required),
      isCorrect: new UntypedFormControl(false)
    });
  }

  public getQuestionFormGroup(name: string): UntypedFormGroup {
    return this.questionsFormGroup.get(name) as UntypedFormGroup;
  }

  public getAnswerFromGroup(questionName: string): UntypedFormGroup {
    return this.getQuestionFormGroup(questionName).get('answers') as UntypedFormGroup;
  }

  /**
   * Only the answers in use count; the others are disabled, see applyShowAnswersState()
   */
  private atLeastOneCorrectAnswer(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const atLeastOneCorrectAnswer = this.answerIndexes
        .map(i => control.get(this.ANSWER_FORM_GROUP_BASE_NAME + i))
        .some(answer => answer?.enabled && !!answer.get('isCorrect').value);
      return atLeastOneCorrectAnswer ? null : {error: 'needs at least one correct answer'};
    };
  }

  public getAnswerCount(questionFormGroupName: string): number {
    return Number(this.getQuestionFormGroup(questionFormGroupName).get('answerCount').value) || SetupComponent.MAX_ANSWERS;
  }

  /**
   * The answer fields in use
   */
  public getAnswerIndexes(questionFormGroupName: string): number[] {
    return this.answerIndexes.slice(0, this.getAnswerCount(questionFormGroupName));
  }

  public canAddAnswer(questionFormGroupName: string): boolean {
    return this.getAnswerCount(questionFormGroupName) < SetupComponent.MAX_ANSWERS;
  }

  public canRemoveAnswer(questionFormGroupName: string): boolean {
    return this.getAnswerCount(questionFormGroupName) > SetupComponent.MIN_ANSWERS;
  }

  /**
   * Adds an empty answer after the others
   */
  public addAnswer(questionFormGroupName: string): void {
    if (!this.canAddAnswer(questionFormGroupName)) {
      return;
    }
    const count = this.getAnswerCount(questionFormGroupName);
    this.getAnswerFromGroup(questionFormGroupName).get(this.ANSWER_FORM_GROUP_BASE_NAME + count).reset({text: null, isCorrect: false});
    this.getQuestionFormGroup(questionFormGroupName).get('answerCount').setValue(count + 1);
    this.applyShowAnswersState(questionFormGroupName, true);
    this.onQuestionsChanged();
  }

  /**
   * Removes an answer; the ones after it move up
   */
  public removeAnswer(questionFormGroupName: string, answerIndex: number): void {
    if (!this.canRemoveAnswer(questionFormGroupName)) {
      return;
    }
    const count = this.getAnswerCount(questionFormGroupName);
    const answers = this.getAnswerFromGroup(questionFormGroupName);
    for (let i = answerIndex; i < count - 1; i++) {
      answers.get(this.ANSWER_FORM_GROUP_BASE_NAME + i).setValue(answers.get(this.ANSWER_FORM_GROUP_BASE_NAME + (i + 1)).value);
    }
    answers.get(this.ANSWER_FORM_GROUP_BASE_NAME + (count - 1)).reset({text: null, isCorrect: false});
    this.getQuestionFormGroup(questionFormGroupName).get('answerCount').setValue(count - 1);
    this.applyShowAnswersState(questionFormGroupName, true);
    this.onQuestionsChanged();
  }

  public getNumberOfQuestions(): number {
    return this.questionFormGroupNames.length;
  }

  private buildSetupQuestionsObject(): IStoredQuestion[] {
    const ret: IStoredQuestion[] = [];
    this.questionFormGroupNames.forEach((name, index) => {
      const questionFormGroup: UntypedFormGroup = this.questionsFormGroup.get(name) as UntypedFormGroup;
      const questionText: string = (questionFormGroup.get('text').value ?? '').toString();
      const mediaSrc: string = questionFormGroup.get('mediaSrc').value.toString();
      const answers: IAnswer[] = [];
      for (let i = 0; i < this.getAnswerCount(name); i++) {
        const answerFormGroup: UntypedFormGroup = questionFormGroup.get('answers').get(this.ANSWER_FORM_GROUP_BASE_NAME + i) as UntypedFormGroup;
        answers.push({
          // answers of questions without answer options may never have been filled in
          text: (answerFormGroup.get('text').value ?? '').toString(),
          isCorrect: !!answerFormGroup.get('isCorrect').value
        });
      }
      const question: IStoredQuestion = {
        id: questionFormGroup.get('id').value,
        ...(questionFormGroup.get('origin').value ? {origin: questionFormGroup.get('origin').value} : {}),
        ...(questionFormGroup.get('solution').value ? {solution: questionFormGroup.get('solution').value} : {}),
        text: questionText,
        answers,
        show: questionFormGroup.get('answersVisible').value as boolean
      };
      const points = Number(questionFormGroup.get('points').value);
      // the default of 1 point is left out, like in savegames from before points could be set
      if (points !== 1) {
        question.points = points;
      }
      const notes: string = (questionFormGroup.get('notes').value ?? '').toString().trim();
      if (notes) {
        question.notes = notes;
      }
      if (mediaSrc) {
        question.mediaDetails = {
          fileSrc: mediaSrc
        };
        const slides: string[] | null = questionFormGroup.get('slides').value;
        if (slides?.length) {
          question.mediaDetails.slides = slides;
        }
        // only a question's own config is stored, the others start as the game's media defaults say
        if (this.questionInitialConfig[index]) {
          question.initialConfig = this.questionInitialConfig[index];
        }
      }
      ret.push(question);
    });
    return ret;
  }

  /**
   * Saves the questions, if they changed: over the version being edited while it is a draft, else as a new version
   */
  public async saveGame(): Promise<void> {
    this.flush();
    if (this.ref == null || !this.canSave) {
      return;
    }
    this.saving = true;
    this.saveError = null;
    try {
      const result = await this.storage.saveVersion(this.ref, this.editor.rounds, this.mediaDefaults, this.getScoringToSave(),
        this.versionExt, this.loadedVersion);
      this.dirty = false;
      this.savedVersion = result.version;
      this.loadedVersion = result.version;
      this.latestVersion = result.version;
      this.loadedIsDraft = result.isDraft;
      const message = result.unchanged ? 'setup.save.unchanged' : result.overwritten ? 'setup.save.draftSaved' : 'setup.save.saved';
      this.snackBar.open(t(message, {version: result.version}), t('common.ok'), {duration: 4000});
    } catch (e) {
      this.saveError = StorageService.getErrorMessage(e);
    } finally {
      this.saving = false;
    }
  }

  /**
   * Plays the saved version, choosing the teams first
   */
  public playSavedVersion(): void {
    const state: IPrepareNavigationState = {locationId: this.ref.location.id, gameName: this.ref.gameName, gameVersion: this.savedVersion};
    this.router.navigate([baseUrlMaster + pathsMaster.prepare], {state});
  }

  onFormEdit(event: Event): void {
    if (!(event.target as HTMLElement).hasAttribute('data-select-question')) {
      this.onQuestionsChanged();
    }
  }

  public onQuestionsChanged(): void {
    this.dirty = true;
    this.checkRevision++;
    this.missing = [];
    this.flush();
    // the saved version no longer is what is shown
    this.savedVersion = null;
  }

  public getGameName(): string {
    return this.game.getGameName();
  }

  // TODO: implement it in a correct way, this is just because of the haste
  /**
   * Questions without answer options keep their answers in the form, disabled, so turning the option back on restores them.
   * The fields beyond the question's number of answers stay disabled.
   */
  public applyShowAnswersState(fgn: string, showAnswers: boolean): void {
    const fga = this.questionsFormGroup.get(fgn).get('answers');
    const count = this.getAnswerCount(fgn);
    for (let i = 0; i < SetupComponent.MAX_ANSWERS; i++) {
      const answer = fga.get(this.ANSWER_FORM_GROUP_BASE_NAME + i);
      // answers beyond the count aren't used, so they neither need text nor count as correct
      if (showAnswers && i < count) {
        answer.enable();
      } else {
        answer.disable();
      }
    }
  }

  setStep(index: number): void {
    this.step = index;
  }

  changeMediaSelection(event: { selection: IMediaSelection; question: number }): void {
    const questionFormGroup = this.questionsFormGroup.controls['question' + event.question];
    const selection = event.selection;
    if (selection?.path) {
      questionFormGroup.get('mediaSrc').setValue(selection.path);
      questionFormGroup.get('slides').setValue(selection.slides ?? null);
    } else {
      questionFormGroup.get('mediaSrc').setValue('');
      questionFormGroup.get('slides').setValue(null);
    }
  }

  /**
   * The points of the question for the panel header
   */
  public getPointsText(questionFormGroupName: string): string {
    const points = Number(this.questionsFormGroup.controls[questionFormGroupName]?.get('points').value);
    if (!Number.isFinite(points)) {
      return '';
    }
    return tn('common.points', points);
  }

  /**
   * The start of the question text, so collapsed questions can be told apart
   */
  public getQuestionPreview(questionFormGroupName: string): string {
    const text = (this.questionsFormGroup.controls[questionFormGroupName]?.get('text').value ?? '').toString().replace(/\s+/g, ' ').trim();
    return text.length > 60 ? text.slice(0, 57) + '…' : text;
  }

  public isCorrectAnswer(questionFormGroupName: string, answerIndex: number): boolean {
    return !!this.getAnswerFromGroup(questionFormGroupName).get(this.ANSWER_FORM_GROUP_BASE_NAME + answerIndex)?.get('isCorrect').value;
  }

  /**
   * The kind of media the question shows, null if it has none
   */
  public getMediaKind(questionFormGroupName: string): TMediaKind | null {
    const questionFormGroup = this.questionsFormGroup.controls[questionFormGroupName];
    return MediaHelper.getMediaKind({
      fileSrc: (questionFormGroup.get('mediaSrc').value ?? '').toString(),
      slides: questionFormGroup.get('slides').value ?? undefined
    });
  }

  changeQuestionConfig(event: { config: IMediaQuestionState; question: number }): void {
    this.questionInitialConfig[event.question] = event.config;
    this.onQuestionsChanged();
  }

  // the labels are keys of texts
  public readonly doubleAnswerOptions: {key: TDoubleAnswerScoring, label: string}[] = [
    {key: 'none', label: 'setup.scoring.double.none'},
    {key: 'plusOne', label: 'setup.scoring.double.plusOne'},
    {key: 'double', label: 'setup.scoring.double.double'}
  ];
  public readonly wrongAnswerOptions: {key: TWrongAnswerScoring, label: string}[] = [
    {key: 'questionPoints', label: 'setup.scoring.wrong.questionPoints'},
    {key: 'one', label: 'setup.scoring.wrong.onePoint'},
    {key: 'none', label: 'setup.scoring.wrong.none'}
  ];

  changeScoring(scoring: Partial<IScoring>): void {
    this.scoring = {...this.scoring, ...scoring};
    this.onQuestionsChanged();
  }

  /**
   * The loaded version's own scoring while it scores the same (also after changing it and back), so saving an older
   * game unchanged adds no version and keeps its scoring from before
   */
  private getScoringToSave(): Partial<IScoring> | undefined {
    if (this.isVersionLoaded && ScoringHelper.isSame(this.scoring, this.versionScoring)) {
      return this.versionScoring;
    }
    return this.scoring;
  }

  changeMediaDefault(kind: TMediaKind, config: IMediaQuestionState): void {
    this.mediaDefaults = {...this.mediaDefaults, [kind]: config};
    this.onQuestionsChanged();
  }

  /**
   * Gives the question its own config, starting as the game's default for its media
   */
  public customizeQuestionConfig(index: number, kind: TMediaKind): void {
    this.questionInitialConfig[index] = {...this.mediaDefaults[kind]};
    this.onQuestionsChanged();
  }

  /**
   * Lets the question start as the game's media defaults say again
   */
  public resetQuestionConfig(index: number): void {
    this.questionInitialConfig[index] = undefined;
    this.onQuestionsChanged();
  }
}
