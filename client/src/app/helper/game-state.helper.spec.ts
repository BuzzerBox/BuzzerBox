import {EGradeResults, EPacketTypes, GameStateHelper, IGameState, IGradeAnswerPacket, PacketHelper} from '../../../../shared/shared';

describe('GameStateHelper', () => {
  const grade = (teamId: string, result: EGradeResults): IGradeAnswerPacket =>
    ({packetType: EPacketTypes.GRADE_ANSWER, teamId, result, revealCorrectAnswers: true});

  let gameState: IGameState;

  beforeEach(() => {
    gameState = {markedTeamIds: ['A'], loggedAnswers: [], activatedAnswers: [], setBuzzerLock: true} as IGameState;
  });

  it('remembers the marked team whose answer was graded correct or double', () => {
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.CORRECT));
    expect(GameStateHelper.isAnswerGraded(gameState, 'A')).toBeTrue();
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.DOUBLE));
    expect(gameState.gradedTeamId).toBe('A');
  });

  it('doesn\'t count a wrong answer or a team that isn\'t marked as graded', () => {
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.WRONG));
    expect(GameStateHelper.isAnswerGraded(gameState, 'A')).toBeFalse();
    GameStateHelper.applyGrade(gameState, grade('B', EGradeResults.CORRECT));
    expect(GameStateHelper.isAnswerGraded(gameState, 'B')).toBeFalse();
  });

  it('forgets the graded answer when the team is unmarked or the question changes', () => {
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.CORRECT));
    GameStateHelper.applyMarkTeam(gameState, PacketHelper.makeUnmarkAllTeamsPacket());
    expect(gameState.gradedTeamId).toBeUndefined();

    gameState.markedTeamIds = ['A'];
    GameStateHelper.applyGrade(gameState, grade('A', EGradeResults.CORRECT));
    GameStateHelper.resetQuestionProgress(gameState);
    expect(gameState.gradedTeamId).toBeUndefined();
  });
});
