import {IGamePacket} from './IGamePacket';
import {EPacketTypes} from '../enums/EPacketTypes';

/**
 * A team as the master has entered it so far, before the game is set up
 */
export interface IPreviewTeam {
    name: string;
    /** "#rrggbb", the color the team will have on the screens */
    color?: string;
    /** whether the master is editing this team's name right now, which the screens highlight */
    editing?: boolean;
}

/**
 * Sent from the master while it enters the teams before a game (prepare game), whenever they change, and passed on by
 * the server to the screens (also to one that registers later), which show them while they wait for the game. Only
 * while no game is set up; an empty list takes them off the screens. The server forgets them when the game is set up
 * or the master leaves.
 */
export interface IPreviewTeamsPacket extends IGamePacket {
    display?: import('./IScreenDesign').IDisplayTheme;
    packetType: EPacketTypes.PREVIEW_TEAMS;
    teams: IPreviewTeam[];
}
