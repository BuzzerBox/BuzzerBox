import {EGradeResults, EPacketTypes, GameStateHelper, IGameState, IGradeAnswerPacket, IQuestion, PacketHelper} from '../../../../shared/shared';

describe('GameStateHelper', () => {
  const grade = (teamId: string, result: EGradeResults): IGradeAnswerPacket =>
    ({packetType: EPacketTypes.GRADE_ANSWER, teamId, result, revealCorrectAnswers: true});

  let gameState: IGameState;

  beforeEach(() => {
    gameState = {markedTeamIds: ['A'], loggedAnswers: [], activatedAnswers: [], setBuzzerLock: true} as IGameState;
  });

  it('[CU0027] remembers the marked team whose answer was graded correct or double', () => {
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.CORRECT));
    expect(GameStateHelper.isAnswerGraded(gameState, 'A')).toBeTrue();
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.DOUBLE));
    expect(gameState.gradedTeamId).toBe('A');
  });

  it('[CU0028] doesn\'t count a wrong answer or a team that isn\'t marked as graded', () => {
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.WRONG));
    expect(GameStateHelper.isAnswerGraded(gameState, 'A')).toBeFalse();
    GameStateHelper.applyGrade(gameState, grade('B', EGradeResults.CORRECT));
    expect(GameStateHelper.isAnswerGraded(gameState, 'B')).toBeFalse();
  });

  it('[CU0029] forgets the graded answer when the team is unmarked or the question changes', () => {
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.CORRECT));
    GameStateHelper.applyMarkTeam(gameState, PacketHelper.makeUnmarkAllTeamsPacket());
    expect(gameState.gradedTeamId).toBeUndefined();

    gameState.markedTeamIds = ['A'];
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.CORRECT));
    GameStateHelper.resetQuestionProgress(gameState);
    expect(gameState.gradedTeamId).toBeUndefined();
  });
});

describe('GameStateHelper multi-answer questions', () => {
  const question = (correct: boolean[], show = true): IQuestion =>
    ({text: 'Q', show, answers: correct.map((isCorrect, i) => ({text: 'A' + i, isCorrect}))});

  it('[CU0030] tells questions with several correct answer options', () => {
    expect(GameStateHelper.isMultiAnswerQuestion(question([true, true, false]))).toBeTrue();
    expect(GameStateHelper.isMultiAnswerQuestion(question([true, false, false]))).toBeFalse();
    // without answer options, the game master decides as before
    expect(GameStateHelper.isMultiAnswerQuestion(question([true, true], false))).toBeFalse();
    expect(GameStateHelper.isMultiAnswerQuestion(null)).toBeFalse();
  });

  it('[CU0031] counts the correct answers that were revealed', () => {
    const q = question([true, true, true, false]);
    const gameState = {activatedAnswers: [{text: 'A1', isCorrect: true}, {text: 'A3', isCorrect: false}]} as IGameState;
    expect(GameStateHelper.countFoundCorrectAnswers(gameState, q)).toBe(1);
    expect(GameStateHelper.areAllCorrectAnswersActivated(gameState, q)).toBeFalse();
  });
});
