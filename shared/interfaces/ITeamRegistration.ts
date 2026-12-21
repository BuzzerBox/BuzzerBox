import {IGamePacket} from './IGamePacket';
import {EPacketTypes} from '../enums/EPacketTypes';

export interface ISetTeamRegistration extends IGamePacket {
    packetType: EPacketTypes.SET_TEAM_REGISTRATION;
    registrationId: number;
    open: boolean;
}

export interface ITeamBuzzersPressed extends IGamePacket {
    packetType: EPacketTypes.TEAM_BUZZERS_PRESSED;
    registrationId: number;
    buzzerType: 'serial' | 'udp';
    buzzerIds: string[];
}
