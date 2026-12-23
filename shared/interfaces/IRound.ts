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

export interface IRoundProgress {
    roundId: string;
    mode: 'classic';
    currentQuestionId: string | null;
    completed: boolean;
}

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
