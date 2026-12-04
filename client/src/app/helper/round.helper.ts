import {IGameProgress, IRound} from '../../../../shared/shared';
import {t, tn} from '../i18n/i18n';

/**
 * The texts about rounds, in the master's language
 */
export class RoundHelper {
  private constructor() {
    // hide public constructor
  }

  /**
   * Its name, or "Round <number>" for a round without one, e.g. the round a game from before rounds becomes
   * @param index its place in the game, counted from 0
   */
  public static getName(round: IRound, index: number): string {
    return round.name?.trim() || this.makeDefaultName(index);
  }

  /**
   * "Round <number>", e.g. for a new round in the editor
   */
  public static makeDefaultName(index: number): string {
    return t('rounds.name', {number: index + 1});
  }

  /**
   * E.g. "Round 2 of 3, question 4 of 10", or just "Question 4 of 10" for a game of one round
   * @param isInSentence whether it follows other words, e.g. "Carries on at …", which only changes the capitals
   */
  public static describeProgress(progress: IGameProgress, isInSentence = false): string {
    const params = {
      round: progress.roundNumber,
      rounds: progress.roundCount,
      number: Math.min(progress.questionNumber, progress.questionCount),
      count: progress.questionCount
    };
    const kind = progress.roundCount > 1 ? 'round' : 'question';
    return t(`rounds.progress.${isInSentence ? 'inSentence' : 'start'}.${kind}`, params);
  }

  /**
   * E.g. "12 questions", or "3 rounds, 30 questions"
   */
  public static describeContents(roundCount: number, questionCount: number): string {
    const questions = tn('games.questionCount', questionCount);
    return roundCount > 1 ? t('rounds.contents', {rounds: roundCount, questions}) : questions;
  }
}
