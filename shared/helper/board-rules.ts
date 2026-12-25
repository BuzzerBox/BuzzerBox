import type {IGameState} from '../interfaces/IGameState';
import type {IBoardProgress, IJeopardyRound, ITile, IStoredQuestion} from '../interfaces/IRound';
import {EGradeResults} from '../enums/EGradeResults';
import type {RoundRules} from './classic-rules';

export const BOARD_COLUMNS = 6;
export const BOARD_ROWS = 5;

export function boardProgress(state?: IGameState): IBoardProgress | undefined {
    const current = state?.roundProgress?.find(r => r.roundId === state.currentRoundId);
    return current?.mode === 'jeopardy' ? current : undefined;
}

export function pageCount(round: IJeopardyRound): number {
    return Math.ceil(round.categories.length / BOARD_COLUMNS) * Math.ceil(round.levels.length / BOARD_ROWS);
}

export function tilePage(round: IJeopardyRound, tile: ITile): number {
    const column = round.categories.findIndex(c => c.id === tile.categoryId);
    const row = round.levels.findIndex(l => l.id === tile.levelId);
    return Math.floor(row / BOARD_ROWS) * Math.ceil(round.categories.length / BOARD_COLUMNS)
        + Math.floor(column / BOARD_COLUMNS);
}

export function drawBoard(round: IJeopardyRound, random: () => number): Record<string, string> {
    return Object.fromEntries(round.tiles.map(tile =>
        [tile.id, tile.questions[Math.floor(random() * tile.questions.length)].id]));
}

export function drawnQuestion(round: IJeopardyRound, p: IBoardProgress): IStoredQuestion | undefined {
    if (!p.activeTileId) { return undefined; }
    const tile = round.tiles.find(t => t.id === p.activeTileId);
    const q = tile.questions.find(candidate => candidate.id === p.drawByTile[tile.id]);
    return {...q, points: round.levels.find(l => l.id === tile.levelId).value};
}

/** Selection and eligibility are independent. The team choosing a tile has no advantage on the buzzer. */
export const boardRules: RoundRules = {
    mayBuzz: (state, teamId) => state.phase === 'question' && boardProgress(state)?.stage === 'open'
        && !state.lockedOutTeamIds?.includes(teamId),
    score: (_state, question, result) => result === EGradeResults.CORRECT ? question.points : -question.points,
    canMove: () => false,
    isLast: (used, count) => used === count
};
