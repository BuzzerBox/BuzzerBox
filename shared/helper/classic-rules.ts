import type {IGameState} from '../interfaces/IGameState';
import type {IQuestion} from '../interfaces/IQuestion';
import type {EGradeResults} from '../enums/EGradeResults';
import {ScoringHelper} from './scoring.helper';

export interface RoundRules {
    mayBuzz(state: IGameState, teamId: string): boolean;
    score(state: IGameState, question: IQuestion, result: EGradeResults): number;
    canMove(index: number, target: number, count: number): boolean;
    isLast(index: number, count: number): boolean;
}

export const classicRules: RoundRules = {
    mayBuzz: (state, teamId) => (!state.phase || state.phase === 'question') && !state.lockedOutTeamIds?.includes(teamId),
    score: (state, question, result) => ScoringHelper.getPointsChange(result, question?.points ?? 1, state.scoring),
    canMove: (index, target, count) => Number.isInteger(target) && target >= 0 && target < count && Math.abs(index - target) === 1,
    isLast: (index, count) => count > 0 && index === count - 1
};
