import {IGamePacket, EPacketTypes, ITeam, IQuestion, IGameState, IGameStorageRef, IScoring} from '../shared';

export interface ISetupPacket extends IGamePacket {
    packetType: EPacketTypes.SETUP_GAME;
    /**
     * The teams playing
     */
    teams: ITeam[];
    questions: IQuestion[];
    rounds?: import('./IRound').IRound[];
    currentGameState?: IGameState
    /**
     * Where the game is stored, so its state is saved there while it is played
     */
    oneTryPerTile?: boolean;
    mediaBase?: string;
    storage?: IGameStorageRef;
    /**
     * Whether storage.stateName is a new state; the server makes the name unique then
     */
    isNewState?: boolean;
    /**
     * How the screens look in this game, see IGameState.themeId
     */
    themeId?: string;
    customTheme?: import('./IScreenDesign').IThemeSnapshot;
    /**
     * How answers are scored in this game, see IGameState.scoring
     */
    scoring?: IScoring;
}
