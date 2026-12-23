import {IGamePacket, EPacketTypes} from '../shared';

export interface ISetQuestionPacket extends IGamePacket {
    packetType: EPacketTypes.SET_QUESTION;
    /**
     * Local destination index, checked against targetId in the active round.
     */
    set: number;
    targetId?: string;
    /** Screens receive the public question only when it opens. */
    screenQuestion?: import('./IRound').IStoredQuestion;
    state?: import('./IGameState').IGameState;
}
