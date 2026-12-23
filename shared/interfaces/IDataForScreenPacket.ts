import {IGamePacket, EPacketTypes, IGameState, ITeam, IQuestion} from '../shared';

export interface IDataForScreenPacket extends IGamePacket {
    display?: import('./IScreenDesign').IDisplayTheme;
    packetType: EPacketTypes.DATA_FOR_SCREEN;
    teams: ITeam[];
    questions?: IQuestion[];
    rounds?: import('./IRound').IClassicRound[];
    gameState: IGameState;
    // A screen can join while the game is waiting for its master. Older servers omit this.
    masterConnected?: boolean;
}
