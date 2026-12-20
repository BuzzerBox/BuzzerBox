import {IGamePacket, EPacketTypes, IGameState, ITeam, IQuestion} from '../shared';

export interface IDataForScreenPacket extends IGamePacket {
    display?: import('./IScreenDesign').IDisplayTheme;
    packetType: EPacketTypes.DATA_FOR_SCREEN;
    teams: ITeam[];
    questions: IQuestion[];
    gameState: IGameState;
}
