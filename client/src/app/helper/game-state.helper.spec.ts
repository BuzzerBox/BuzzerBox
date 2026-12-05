import {GameStateHelper, IGameState, IQuestion} from '../../../../shared/shared';

describe('GameStateHelper multi-answer questions', () => {
  const question = (correct: boolean[], show = true): IQuestion =>
    ({text: 'Q', show, answers: correct.map((isCorrect, i) => ({text: 'A' + i, isCorrect}))});

  it('tells questions with several correct answer options', () => {
    expect(GameStateHelper.isMultiAnswerQuestion(question([true, true, false]))).toBeTrue();
    expect(GameStateHelper.isMultiAnswerQuestion(question([true, false, false]))).toBeFalse();
    // without answer options, the game master decides as before
    expect(GameStateHelper.isMultiAnswerQuestion(question([true, true], false))).toBeFalse();
    expect(GameStateHelper.isMultiAnswerQuestion(null)).toBeFalse();
  });

  it('counts the correct answers that were revealed', () => {
    const q = question([true, true, true, false]);
    const gameState = {activatedAnswers: [{text: 'A1', isCorrect: true}, {text: 'A3', isCorrect: false}]} as IGameState;
    expect(GameStateHelper.countFoundCorrectAnswers(gameState, q)).toBe(1);
    expect(GameStateHelper.areAllCorrectAnswersActivated(gameState, q)).toBeFalse();
  });
});
