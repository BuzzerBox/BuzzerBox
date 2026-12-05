import {Component, Inject} from '@angular/core';
import {MAT_DIALOG_DATA, MatDialog, MatDialogRef} from '@angular/material/dialog';
import {EGradeResults, IAnswer, IScoring, ScoringHelper} from '../../../../../../../shared/shared';
import {openReleaseConfirmation} from '../release-confirmation';

export interface IDialogGradeAnswerOption {
  answer: IAnswer;
  // A, B, C, … as in the question pane
  letter: string;
  // revealed answers can't be given again
  isRevealed: boolean;
}

export interface IDialogGradeAnswerData {
  teamName: string;
  // what the current question is worth
  points: number;
  // the answer options, to pick the one the team gave; empty for a question without answer options
  answers: IDialogGradeAnswerOption[];
  // the screens don't show the answers yet, e.g. until the media ended
  answersHiddenOnScreens: boolean;
  // what a double and a wrong answer are worth in this game
  scoring: IScoring;
  // the question has several correct answer options, see GameStateHelper.isMultiAnswerQuestion
  isMultiAnswer?: boolean;
  // how many of its correct answers aren't revealed yet
  correctAnswersLeft?: number;
}

/**
 * What the hint below the answer options is about, see DialogGradeAnswerComponent.getHintState()
 */
export type TGradeHintState = 'none' | 'correct' | 'wrong';

/**
 * The dialog's result for releasing the buzzers without grading the answer, e.g. when a team buzzed by mistake
 */
export const RELEASE_WITHOUT_GRADE = 'release';

export interface IGradeDialogGrade {
  result: EGradeResults;
  // the answer option the team gave, if the master picked one
  answer?: IAnswer;
}

/**
 * Closing it without a result (with the X or "Später bewerten"; clicking outside doesn't close it) leaves the team
 * marked and the buzzers locked
 */
export type TGradeDialogResult = IGradeDialogGrade | typeof RELEASE_WITHOUT_GRADE;

/**
 * Opens on the master when a team buzzed; closes with how its answer was graded
 */
@Component({
    selector: 'app-dialog-grade-answer',
    templateUrl: './dialog-grade-answer.component.html',
    styleUrls: ['./dialog-grade-answer.component.css'],
    standalone: false
})
export class DialogGradeAnswerComponent {
  public readonly EGradeResults = EGradeResults;
  public selectedAnswer: IAnswer | null = null;

  constructor(@Inject(MAT_DIALOG_DATA) public data: IDialogGradeAnswerData,
              private dialogRef: MatDialogRef<DialogGradeAnswerComponent, TGradeDialogResult>,
              private dialog: MatDialog) { }

  /**
   * Only once confirmed; cancelling goes back to grading, with the picked answer still picked
   */
  public releaseWithoutGrade(): void {
    const confirmRef = openReleaseConfirmation(this.dialog, this.data.teamName);
    // this closes when the team is no longer marked, e.g. after a release from the box; the question is moot then
    const closedSubscription = this.dialogRef.beforeClosed().subscribe(() => confirmRef.close(false));
    confirmRef.afterClosed().subscribe(confirmed => {
      closedSubscription.unsubscribe();
      if (confirmed) {
        this.dialogRef.close(RELEASE_WITHOUT_GRADE);
      }
    });
  }

  /**
   * What the hint below the answer options is about: no answer picked, a correct or a wrong one
   */
  public getHintState(): TGradeHintState {
    return this.selectedAnswer == null ? 'none' : this.selectedAnswer.isCorrect ? 'correct' : 'wrong';
  }

  /**
   * The hints this dialog can show, given the answers that can still be picked; they all take the same place
   */
  public getHintStates(): TGradeHintState[] {
    const pickable = this.data.answers.filter(option => !option.isRevealed).map(option => option.answer);
    return [
      'none',
      ...(pickable.some(answer => answer.isCorrect) ? ['correct' as const] : []),
      ...(pickable.some(answer => !answer.isCorrect) ? ['wrong' as const] : [])
    ];
  }

  public getHintText(state: TGradeHintState): string {
    const hidden = this.data.answersHiddenOnScreens;
    if (state !== 'none') {
      const color = state === 'correct' ? 'grün' : 'rot';
      return hidden
        ? `Die Antworten sind auf der Anzeige noch verborgen; diese leuchtet ${color} auf, sobald sie erscheinen.`
        : `Diese Antwort leuchtet auf der Anzeige ${color} auf.`;
    }
    if (this.data.isMultiAnswer) {
      return 'Diese Frage hat mehrere richtige Antworten. Wähle die, die das Team gegeben hat: Sie leuchtet auf, und alle '
        + 'Teams dürfen wieder buzzern, bis alle gefunden sind. Ohne Auswahl deckt „Richtig“ keine auf und beendet die Frage.';
    }
    return hidden ? 'Die Antworten sind auf der Anzeige noch verborgen.' : 'Ohne Auswahl leuchten bei „Richtig“ alle richtigen Antworten auf.';
  }

  /**
   * For a question with several correct answers, after the picked correct one: the others are still to be found
   */
  public getGoesOnHint(state: TGradeHintState = this.getHintState()): string | null {
    const left = (this.data.correctAnswersLeft ?? 0) - 1;
    if (!this.data.isMultiAnswer || state !== 'correct' || left < 1) {
      return null;
    }
    return left === 1
      ? 'Danach dürfen alle Teams wieder buzzern: Noch 1 richtige Antwort ist zu finden.'
      : `Danach dürfen alle Teams wieder buzzern: Noch ${left} richtige Antworten sind zu finden.`;
  }

  public formatPoints(points: number): string {
    return points === 1 ? '1 Punkt' : `${points} Punkte`;
  }

  /**
   * What the grade does to the team's points, e.g. " (+2 Punkte)"; nothing when it doesn't change them
   */
  public formatChange(result: EGradeResults): string {
    const change = ScoringHelper.getPointsChange(result, this.data.points, this.data.scoring);
    if (change === 0) {
      return '';
    }
    return ` (${change > 0 ? '+' : '−'}${this.formatPoints(Math.abs(change))})`;
  }

  /**
   * Picking the selected answer again unselects it
   */
  public toggleAnswer(answer: IAnswer): void {
    this.selectedAnswer = this.selectedAnswer === answer ? null : answer;
  }

  /**
   * A picked answer decides the grade: a correct one can't be graded as wrong, a wrong one not as correct or double
   */
  public isAllowed(result: EGradeResults): boolean {
    if (this.selectedAnswer == null) {
      return true;
    }
    return this.selectedAnswer.isCorrect ? result !== EGradeResults.WRONG : result === EGradeResults.WRONG;
  }

  public grade(result: EGradeResults): IGradeDialogGrade {
    return this.selectedAnswer ? {result, answer: this.selectedAnswer} : {result};
  }
}
