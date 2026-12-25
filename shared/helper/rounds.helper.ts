import {drawBoard, pageCount, tilePage} from './board-rules';
import type {IGameDefinition, IGameInstanceState, IGameBundle} from '../interfaces/IGameDefinition';
import type {IGameState} from '../interfaces/IGameState';
import type {IClassicRound, INavigationContext, IRound, IStoredQuestion, ITile} from '../interfaces/IRound';
import type {IQuestion} from '../interfaces/IQuestion';
import {MediaHelper} from './media.helper';
import {StorageApiHelper} from './storage-api.helper';
import {ScoringHelper} from './scoring.helper';

function check(condition: unknown, where: string): asserts condition {
    if (!condition) { throw new Error('Invalid game: ' + where); }
}

export interface IQuestionGroup {
    round: IRound;
    tile?: ITile;
    reserve: boolean;
    questions: IStoredQuestion[];
}

/** Storage walks all groups. Gameplay may only use the assigned questions of playable rounds. */
export class Rounds {
    static groups(rounds: IRound[]): IQuestionGroup[] {
        return rounds.flatMap(round => {
            const groups: IQuestionGroup[] = round.mode === 'classic'
                ? [{round, questions: round.questions, reserve: false}]
                : round.tiles.map(tile => ({round, tile, questions: tile.questions, reserve: false}));
            return [...groups, {round, questions: round.unassignedQuestions, reserve: true}];
        });
    }

    static all(rounds: IRound[]): IStoredQuestion[] {
        return this.groups(rounds).flatMap(g => g.questions);
    }

    static assigned(rounds: IRound[]): IStoredQuestion[] {
        return this.groups(rounds).filter(g => !g.reserve).flatMap(g => g.questions);
    }

    static reserveCount(rounds: IRound[]): number {
        return rounds.reduce((n, r) => n + r.unassignedQuestions.length, 0);
    }

    static problem(q: IQuestion, pool: boolean): 'text' | 'solution' | 'options' | 'points' | undefined {
        if (!q.text?.trim()) { return 'text'; }
        if (q.show && (q.answers.length < 2 || q.answers.length > 4 || q.answers.some(a => !a.text?.trim())
            || !q.answers.some(a => a.isCorrect))) { return 'options'; }
        if (pool && !q.show && !q.solution?.trim()) { return 'solution'; }
        if (!pool && q.points != null && (!Number.isSafeInteger(q.points) || q.points < 1)) { return 'points'; }
        return undefined;
    }

    static count(rounds: IRound[]): number {
        return rounds.reduce((n, r) => n + (r.mode === 'classic' ? r.questions.length : r.tiles.length), 0);
    }

    static poolCount(rounds: IRound[]): number {
        return this.groups(rounds).reduce((n, g) => n + (g.tile ? g.questions.length : 0), 0);
    }

    static startBlock(rounds: IRound[]): 'incomplete' | undefined {
        return !rounds?.length || rounds.some(r => !r.name?.trim() || (r.mode === 'classic'
            ? !r.questions?.length || r.questions.some(q => this.problem(q, false))
            : !r.tiles?.length || r.tiles.some(t => !t.questions.length || t.questions.some(q => this.problem(q, true)))))
            ? 'incomplete' : undefined;
    }

    static validate(rounds: IRound[]): void {
        check(Array.isArray(rounds) && rounds.length, 'rounds');
        const ids = new Set<string>();
        const add = (id: string, where: string) => {
            check(typeof id === 'string' && id.trim() && !ids.has(id), where + ' id');
            ids.add(id);
        };
        for (const r of rounds) {
            add(r?.id, 'round');
            check(typeof r.name === 'string' && !!r.name.trim(), r.id);
            if (r.mode === 'classic') {
                check(!('tiles' in r) && !('categories' in r) && !('levels' in r), r.id + ' mixed modes');
                continue;
            }
            check(!('questions' in r), r.id + ' unexpected questions');
            check(r.mode === 'jeopardy' && Array.isArray(r.categories) && r.categories.length
                && Array.isArray(r.levels) && r.levels.length && Array.isArray(r.tiles)
                && r.tiles.length === r.levels.length * r.categories.length, r.id + ' grid');
            const columns = new Map<string, Set<string>>();
            const names = new Set<string>();
            for (const c of r.categories) {
                add(c?.id, 'category');
                const name = typeof c.name === 'string' && c.name.trim().toLowerCase();
                check(name && !names.has(name), r.id + ' category');
                names.add(name);
                columns.set(c.id, new Set());
            }
            const values = new Set<number>();
            const levels = new Set<string>();
            for (const level of r.levels) {
                add(level?.id, 'level');
                check(Number.isSafeInteger(level.value) && level.value > 0 && !values.has(level.value), r.id + ' level');
                values.add(level.value);
                levels.add(level.id);
            }
            for (const tile of r.tiles) {
                add(tile?.id, 'tile');
                const column = columns.get(tile.categoryId);
                check(column && levels.has(tile.levelId) && !column.has(tile.levelId), tile.id + ' location');
                column.add(tile.levelId);
            }
        }
        for (const group of this.groups(rounds)) {
            check(Array.isArray(group.questions), group.round.id + ' questions');
            for (const q of group.questions) {
                add(q?.id, 'question');
                check(typeof q.text === 'string' && typeof q.show === 'boolean' && Array.isArray(q.answers)
                    && q.answers.every(a => typeof a?.text === 'string' && typeof a.isCorrect === 'boolean')
                    && q.answers.length <= 4 && (q.origin == null || typeof q.origin === 'string')
                    && (q.solution == null || typeof q.solution === 'string')
                    && (q.notes == null || typeof q.notes === 'string')
                    && (q.points == null || typeof q.points === 'number')
                    && (q.mediaDetails == null || (typeof q.mediaDetails.fileSrc === 'string'
                        && (q.mediaDetails.slides == null || (Array.isArray(q.mediaDetails.slides)
                            && q.mediaDetails.slides.every(s => typeof s === 'string'))))), q.id);
            }
        }
    }

    static legacy(questions: IQuestion[]): IClassicRound {
        check(Array.isArray(questions), 'questions');
        return {id: 'legacy-r1', name: 'Quiz', mode: 'classic', unassignedQuestions: [],
            questions: questions.map((q, i) => ({...q, id: 'legacy-r1-q' + (i + 1), show: q.show ?? false,
                answers: q.answers ?? []}))};
    }

    static definition(raw: IGameDefinition): IGameDefinition {
        check(raw?.kind === 'game' && [4, 5].includes(raw.formatVersion)
            && Number.isSafeInteger(raw.version) && raw.version > 0, 'version');
        const {questions, ...rest} = raw;
        check(raw.formatVersion === 4 ? raw.rounds == null : questions == null, 'mixed formats');
        for (const settings of [raw.ext, raw.mediaDefaults]) {
            check(settings == null || (typeof settings === 'object' && !Array.isArray(settings)), 'settings');
        }
        check(raw.scoring == null || ScoringHelper.isValid(raw.scoring), 'scoring');
        const rounds = raw.formatVersion === 4 ? [this.legacy(questions)] : raw.rounds;
        this.validate(rounds);
        return {...rest, formatVersion: 5, rounds};
    }

    static bundle(raw: IGameBundle): IGameBundle {
        check(raw?.kind === 'bundle' && raw.formatVersion === raw.game?.formatVersion, 'bundle');
        const game = this.definition(raw.game);
        return {...raw, formatVersion: 5, game, state: raw.state == null ? undefined : this.state(raw.state, game)};
    }

    static state(raw: IGameInstanceState, game: IGameDefinition): IGameInstanceState {
        check(raw?.kind === 'state' && raw.gameVersion === game.version && raw.gameState && Array.isArray(raw.teams)
            && [4, 5].includes(raw.formatVersion) && !this.startBlock(game.rounds), 'state');
        const state = {...raw.gameState};
        const rounds = game.rounds;
        if (raw.formatVersion === 4) {
            check(rounds.length === 1 && rounds[0].mode === 'classic', 'legacy state');
            const index = state.currentQuestionNumber ?? 0;
            check(Number.isInteger(index) && index >= 0, 'question index');
            if (index >= rounds[0].questions.length) {
                console.warn('Restoring an old save at the final question because the saved position exceeds the list');
            }
            this.init(state, rounds, state.welcome ? 'welcome' : 'question', Math.min(index, rounds[0].questions.length - 1));
        }
        state.currentQuestionNumber = this.index(state, rounds);
        state.welcome = state.phase === 'welcome';
        return {...raw, formatVersion: 5, gameState: state};
    }

    /** Keep view indices out of both JSON exports and on-box saves. */
    static forStorage(state: IGameInstanceState): IGameInstanceState {
        const gameState = {...state.gameState};
        if (gameState.currentRoundId) {
            delete gameState.currentQuestionNumber;
            delete gameState.welcome;
        }
        return {...state, gameState};
    }

    static playable(game: IGameDefinition, mediaBase: string): IRound[] {
        check(!this.startBlock(game.rounds), 'unplayable');
        const prepare = (questions: IStoredQuestion[]) =>
            MediaHelper.applyMediaDefaults(questions, game.mediaDefaults).map((q, i) => {
                const details = q.mediaDetails;
                const resolve = (path: string) => mediaBase + StorageApiHelper.encodePath(path);
                return {...q, id: questions[i].id, ...(details?.fileSrc ? {mediaDetails: {...details,
                    fileSrc: resolve(details.fileSrc), slides: details.slides?.map(resolve)}} : {})};
            });
        return game.rounds.map(r => r.mode === 'classic'
            ? {...r, unassignedQuestions: [], questions: prepare(r.questions)}
            : {...r, unassignedQuestions: [], tiles: r.tiles.map(t => ({...t, questions: prepare(t.questions)}))});
    }

    /** Only the server supplies a generator. A client cannot select the draws in SETUP_GAME. */
    static init(state: IGameState, rounds: IRound[], phase: 'welcome' | 'question', index = 0, random?: () => number): void {
        state.roundProgress = rounds.map(r => r.mode === 'classic'
            ? {roundId: r.id, mode: 'classic', currentQuestionId: null, completed: false}
            : {roundId: r.id, mode: 'jeopardy', currentQuestionId: null, completed: false,
                drawByTile: random && drawBoard(r, random), usedTileIds: [], activeTileId: null, pickingTeamId: null,
                stage: 'board', solutionRevealed: false, boardPage: 0, attempt: 0});
        if (rounds.some(r => r.mode === 'jeopardy')) { state.oneTryPerTile ??= true; }
        state.currentRoundId = rounds[0].id;
        state.phase = phase;
        state.navigationRevision = 0;
        state.welcome = phase === 'welcome';
        state.currentQuestionNumber = index;
        if (!state.welcome && rounds[0].mode === 'classic') {
            state.roundProgress[0].currentQuestionId = rounds[0].questions[index].id;
        }
    }

    static index(state: IGameState, rounds: IRound[]): number {
        const pos = rounds.findIndex(r => r.id === state.currentRoundId);
        check(pos >= 0 && Array.isArray(state.roundProgress) && state.roundProgress.length === rounds.length
            && Number.isSafeInteger(state.navigationRevision) && state.navigationRevision >= 0
            && (state.phase === 'question' || (pos === 0 ? state.phase === 'welcome' : state.phase === 'intermission')), 'phase');
        let index = 0;
        rounds.forEach((round, i) => {
            const p = state.roundProgress[i];
            check(p?.roundId === round.id && p.mode === round.mode && p.completed === (i < pos), 'progress ' + round.id);
            if (round.mode === 'jeopardy') {
                check(p.mode === 'jeopardy' && typeof state.oneTryPerTile === 'boolean' &&
                    p.drawByTile && Object.keys(p.drawByTile).length === round.tiles.length &&
                    round.tiles.every(t => t.questions.some(q => q.id === p.drawByTile[t.id])), 'draw ' + round.id);
                const ids = new Set(round.tiles.map(t => t.id));
                const used = new Set(p.usedTileIds);
                const active = round.tiles.find(t => t.id === p.activeTileId);
                check(Array.isArray(p.usedTileIds) && used.size === p.usedTileIds.length && p.usedTileIds.every(id => ids.has(id))
                    && Number.isSafeInteger(p.boardPage) && p.boardPage >= 0 && p.boardPage < pageCount(round)
                    && Number.isSafeInteger(p.attempt) && p.attempt >= 0 && typeof p.solutionRevealed === 'boolean'
                    && (p.pickingTeamId === null || typeof p.pickingTeamId === 'string'), 'board ' + round.id);
                if (p.stage === 'board') {
                    check(p.activeTileId === null && p.currentQuestionId === null && !p.solutionRevealed && !p.winnerId,
                        'idle board ' + round.id);
                } else {
                    check(i === pos && state.phase === 'question' && ['reading', 'open', 'buzzed', 'closed'].includes(p.stage)
                        && active && p.boardPage === tilePage(round, active) && p.currentQuestionId === p.drawByTile[active.id]
                        && used.has(active.id) === (p.stage === 'closed') && (p.stage === 'closed' || (!p.solutionRevealed && !p.winnerId))
                        && (state.markedTeamIds?.length ?? 0) === (p.stage === 'buzzed' ? 1 : 0), 'active tile ' + round.id);
                }
                if (i < pos) { check(used.size === ids.size, 'unfinished board'); }
                if (i > pos || (i === pos && state.phase !== 'question')) {
                    check(!used.size && !p.pickingTeamId, 'future board');
                }
                return;
            }
            if (i < pos || (i === pos && state.phase === 'question')) {
                const at = round.questions.findIndex(q => q.id === p.currentQuestionId);
                check(at >= 0 && (i === pos || at === round.questions.length - 1), 'question ' + round.id);
                if (i === pos) { index = at; }
            } else { check(p.currentQuestionId === null, 'inactive ' + round.id); }
        });
        return index;
    }

    static context(state: IGameState): INavigationContext | undefined {
        if (!state?.currentRoundId) { return undefined; }
        return {roundId: state.currentRoundId, revision: state.navigationRevision,
            questionId: state.roundProgress.find(p => p.roundId === state.currentRoundId)?.currentQuestionId};
    }

    static matches(state: IGameState, context?: INavigationContext): boolean {
        const actual = this.context(state);
        return !actual || (!!context && actual.roundId === context.roundId && actual.revision === context.revision
            && actual.questionId === context.questionId);
    }
}
