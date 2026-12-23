import {EPacketTypes} from '../enums/EPacketTypes';
import {IGamePacket} from './IGamePacket';

export interface IUnlockTeams extends IGamePacket {
    packetType: EPacketTypes.UNLOCK_TEAMS;
    lockoutRevision: number;
    // Explicit null means all. A missing target must never unlock everyone.
    teamId: string | null;
}

export interface ITeamLockoutsChanged extends IGamePacket {
    packetType: EPacketTypes.TEAM_LOCKOUTS_CHANGED;
    lockoutRevision: number;
    lockedOutTeamIds: string[];
    currentQuestionNumber: number;
    setBuzzerLock: boolean;
}
