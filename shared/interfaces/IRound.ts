import type {EPacketTypes} from '../enums/EPacketTypes';
import type {IGamePacket} from './IGamePacket';
import type {IQuestion} from './IQuestion';

export interface IStoredQuestion extends IQuestion {
    /** Editor-only hint when an assignment was removed. */
    origin?: string;
    id: string;
}

interface IRoundBase {
    id: string;
    name: string;
    unassignedQuestions: IStoredQuestion[];
}

export interface IClassicRound extends IRoundBase {
    mode: 'classic';
    questions: IStoredQuestion[];
}

export interface ITile {
    id: string;
    categoryId: string;
    levelId: string;
    questions: IStoredQuestion[];
}

export interface IJeopardyRound extends IRoundBase {
    mode: 'jeopardy';
    categories: {id: string, name: string}[];
    levels: {id: string, value: number}[];
    tiles: ITile[];
}

export type IRound = IClassicRound | IJeopardyRound;

interface IRoundPosition {
    roundId: string;
    currentQuestionId: string | null;
    completed: boolean;
}

export interface IBoardProgress extends IRoundPosition {
    mode: 'jeopardy';
    /** Only persisted on the box. Never sent to a screen. */
    drawByTile?: Record<string, string>;
    usedTileIds: string[];
    activeTileId: string | null;
    pickingTeamId: string | null;
    stage: 'board' | 'reading' | 'open' | 'buzzed' | 'closed';
    solutionRevealed: boolean;
    boardPage: number;
    attempt: number;
    winnerId?: string;
}

export type IRoundProgress = (IRoundPosition & {mode: 'classic'}) | IBoardProgress;

export interface IBoardUpdate extends IGamePacket {
    packetType: EPacketTypes.BOARD_STATE;
    state: import('./IGameState').IGameState;
    question?: IStoredQuestion;
}

export type BoardCommand =
    | {packetType: EPacketTypes.SET_PICKING_TEAM, teamId: string}
    | {packetType: EPacketTypes.SET_BOARD_PAGE, page: number}
    | {packetType: EPacketTypes.SELECT_QUESTION, tileId: string}
    | {packetType: EPacketTypes.OPEN_BUZZERS | EPacketTypes.CLOSE_TILE | EPacketTypes.SHOW_SOLUTION | EPacketTypes.RETURN_TO_BOARD};

export interface ISetRound extends IGamePacket {
    packetType: EPacketTypes.SET_ROUND;
    targetId: string;
    state?: import('./IGameState').IGameState;
}

export interface INavigationContext {
    roundId: string;
    questionId: string | null;
    revision: number;
}
