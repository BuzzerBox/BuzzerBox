import {EGradeResults, ScoringHelper} from '../../../../shared/shared';

describe('ScoringHelper', () => {
  it('[CU0038] scores as before the settings existed when a game has none', () => {
    expect(ScoringHelper.complete(undefined)).toEqual({doubleAnswer: 'double', wrongAnswer: 'questionPoints', lockAfterWrongAnswer: false});
    expect(ScoringHelper.complete({doubleAnswer: 'none'})).toEqual({doubleAnswer: 'none', wrongAnswer: 'questionPoints', lockAfterWrongAnswer: false});
  });

  it('[CU0039] starts new games without a double grade or deduction', () => {
    expect(ScoringHelper.NEW_GAME_SCORING).toEqual({doubleAnswer: 'none', wrongAnswer: 'none', lockAfterWrongAnswer: false});
    expect(ScoringHelper.isAllowed(EGradeResults.DOUBLE, ScoringHelper.NEW_GAME_SCORING)).toBeFalse();
    expect(ScoringHelper.getPointsChange(EGradeResults.WRONG, 3, ScoringHelper.NEW_GAME_SCORING)).toBe(0);
  });

  it('[CU0001] awards the points of the question for a correct answer', () => {
    expect(ScoringHelper.getPointsChange(EGradeResults.CORRECT, 3, {doubleAnswer: 'plusOne', wrongAnswer: 'none'})).toBe(3);
  });

  it('[CU0040] awards twice the points, or one more, for a double answer', () => {
    expect(ScoringHelper.getPointsChange(EGradeResults.DOUBLE, 3, {doubleAnswer: 'double'})).toBe(6);
    expect(ScoringHelper.getPointsChange(EGradeResults.DOUBLE, 3, {doubleAnswer: 'plusOne'})).toBe(4);
  });

  it('[CU0041] deducts the points of the question, one point or nothing for a wrong answer', () => {
    expect(ScoringHelper.getPointsChange(EGradeResults.WRONG, 3, {wrongAnswer: 'questionPoints'})).toBe(-3);
    expect(ScoringHelper.getPointsChange(EGradeResults.WRONG, 3, {wrongAnswer: 'one'})).toBe(-1);
    expect(ScoringHelper.getPointsChange(EGradeResults.WRONG, 3, {wrongAnswer: 'none'})).toBe(0);
  });

  it('[CU0042] allows a double grade only in games that have it', () => {
    expect(ScoringHelper.isAllowed(EGradeResults.DOUBLE, undefined)).toBeTrue();
    expect(ScoringHelper.isAllowed(EGradeResults.DOUBLE, {doubleAnswer: 'plusOne'})).toBeTrue();
    expect(ScoringHelper.isAllowed(EGradeResults.DOUBLE, {doubleAnswer: 'none'})).toBeFalse();
    expect(ScoringHelper.isAllowed(EGradeResults.WRONG, {doubleAnswer: 'none'})).toBeTrue();
  });

  it('[CU0310] accepts only a boolean lockout setting and compares it with the legacy default', () => {
    expect(ScoringHelper.isValid({lockAfterWrongAnswer: true})).toBeTrue();
    expect(ScoringHelper.isValid({lockAfterWrongAnswer: 'false'})).toBeFalse();
    expect(ScoringHelper.isSame(undefined, {lockAfterWrongAnswer: false})).toBeTrue();
    expect(ScoringHelper.isSame(undefined, {lockAfterWrongAnswer: true})).toBeFalse();
  });

  it('[CU0043] compares the scoring, also with missing settings', () => {
    expect(ScoringHelper.isSame(undefined, {doubleAnswer: 'double', wrongAnswer: 'questionPoints'})).toBeTrue();
    expect(ScoringHelper.isSame({doubleAnswer: 'none'}, {doubleAnswer: 'none', wrongAnswer: 'questionPoints'})).toBeTrue();
    expect(ScoringHelper.isSame(undefined, ScoringHelper.NEW_GAME_SCORING)).toBeFalse();
  });

  it('[CU0044] accepts only known settings', () => {
    expect(ScoringHelper.isValid({doubleAnswer: 'plusOne', wrongAnswer: 'one'})).toBeTrue();
    expect(ScoringHelper.isValid({})).toBeTrue();
    expect(ScoringHelper.isValid({doubleAnswer: 'triple'})).toBeFalse();
    expect(ScoringHelper.isValid({wrongAnswer: true})).toBeFalse();
    expect(ScoringHelper.isValid({other: 'none'})).toBeFalse();
    expect(ScoringHelper.isValid([])).toBeFalse();
  });
});
