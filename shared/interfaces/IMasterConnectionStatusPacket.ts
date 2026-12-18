import {EPacketTypes, IGamePacket} from '../shared';

export interface IMasterConnectionStatusPacket extends IGamePacket {
    packetType: EPacketTypes.MASTER_CONNECTION_STATUS;
    connected: boolean;
}
