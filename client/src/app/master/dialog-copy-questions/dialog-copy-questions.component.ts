import {t} from '../../i18n/i18n';
import {Component, Inject} from '@angular/core';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {MatSnackBar} from '@angular/material/snack-bar';
import {Rounds, IGameInfo, IQuestion, IStorageLocation, MediaHelper, TMediaKind} from '../../../../../shared/shared';
import {IGameRef, StorageService} from '../../services/storage.service';

export interface IDialogCopyQuestionsData {
  // the game the questions are added to, whose media get the copies
  game: IGameRef;
  requireComplete?: boolean;
}

/**
 * Closes with the copied questions, whose media are in the game's media now, or without a result when cancelled
 */
export type TDialogCopyQuestionsResult = IQuestion[] | undefined;

/**
 * Picks questions of another game (or of the same one) and copies them, with their media, into the game being edited
 */
@Component({
    selector: 'app-dialog-copy-questions',
    templateUrl: './dialog-copy-questions.component.html',
    styleUrls: ['./dialog-copy-questions.component.css'],
    standalone: false
})
export class DialogCopyQuestionsComponent {
  public location: IStorageLocation | null = null;
  public games: IGameInfo[] | null = null;
  public gameName: string | null = null;
  // the questions of the chosen game's latest version
  public questions: IQuestion[] | null = null;
  public origins: string[] = [];
  public version: number | null = null;
  public selected = new Set<number>();
  public loading = false;
  public copying = false;
  public error: string | null = null;
  private readonly mediaKindIcons: Record<TMediaKind, string> = {image: 'image', playable: 'movie', slideshow: 'burst_mode'};

  constructor(@Inject(MAT_DIALOG_DATA) public data: IDialogCopyQuestionsData, private storage: StorageService,
              private dialogRef: MatDialogRef<DialogCopyQuestionsComponent, TDialogCopyQuestionsResult>, private snackBar: MatSnackBar) { }

  public async chooseLocation(location: IStorageLocation | null): Promise<void> {
    if (location?.id === this.location?.id) {
      return;
    }
    this.location = location;
    this.games = null;
    this.chooseGameName(null);
    if (location == null) {
      return;
    }
    try {
      // only games with questions, which have a version
      const games = (await this.storage.listGames(location)).filter(game => game.latestVersion != null);
      if (this.location === location) {
        this.games = games;
      }
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    }
  }

  public async chooseGame(gameName: string | null): Promise<void> {
    this.chooseGameName(gameName);
    if (gameName == null || this.location == null) {
      return;
    }
    const ref: IGameRef = {location: this.location, gameName};
    this.loading = true;
    try {
      const definition = await this.storage.getVersion(ref, 'latest');
      if (this.gameName === gameName) {
        this.origins = [];
        this.questions = definition.rounds ? Rounds.groups(definition.rounds).flatMap(({round, reserve, tile, questions}) => {
          let name = round.name;
          if (reserve) { name += ' · ' + t('rounds.reserve'); }
          if (round.mode === 'jeopardy' && tile) {
            name += ' · ' + round.categories.find(c => c.id === tile.categoryId).name
              + ' · ' + round.levels.find(l => l.id === tile.levelId).value;
          }
          this.origins.push(...questions.map(() => name));
          return questions;
        }) : definition.questions ?? [];
        this.version = definition.version;
      }
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    } finally {
      this.loading = false;
    }
  }

  private chooseGameName(gameName: string | null): void {
    this.gameName = gameName;
    this.questions = null;
    this.version = null;
    this.selected.clear();
    this.error = null;
  }

  public isThisGame(game: IGameInfo): boolean {
    return game.name === this.data.game.gameName && this.location?.id === this.data.game.location.id;
  }

  public toggle(index: number): void {
    if (this.selected.has(index)) {
      this.selected.delete(index);
    } else {
      this.selected.add(index);
    }
  }

  public areAllSelected(): boolean {
    return !!this.questions?.length && this.selected.size === this.questions.length;
  }

  public toggleAll(): void {
    if (this.areAllSelected()) {
      this.selected.clear();
    } else {
      this.questions?.forEach((_, i) => this.selected.add(i));
    }
  }

  public getMediaIcon(question: IQuestion): string | null {
    const kind = MediaHelper.getMediaKind(question.mediaDetails);
    return kind ? this.mediaKindIcons[kind] : null;
  }

  /**
   * Copies the media of the picked questions into the game, in the order of the other game
   */
  public async copy(): Promise<void> {
    if (this.copying || this.location == null || this.gameName == null || this.selected.size === 0) {
      return;
    }
    this.copying = true;
    this.error = null;
    try {
      const indexes = [...this.selected].sort((a, b) => a - b);
      if (this.data.requireComplete && indexes.some(i => Rounds.problem(this.questions[i], false))) {
        this.error = t('rounds.copyIncomplete');
        return;
      }
      const selection = this.origins.length ? indexes.map(i => this.questions[i].id) : indexes;
      const result = await this.storage.copyQuestions(this.data.game, {location: this.location, gameName: this.gameName},
        this.version, selection);
      if (result.missingMedia.length) {
        this.snackBar.open(t('copyQuestions.missingMedia', {media: result.missingMedia.join(', ')}), t('common.ok'), {duration: 8000});
      }
      this.dialogRef.close(result.questions);
    } catch (e) {
      this.error = StorageService.getErrorMessage(e);
    } finally {
      this.copying = false;
    }
  }
}
