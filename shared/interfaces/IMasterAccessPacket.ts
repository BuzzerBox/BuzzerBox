import {IGamePacket, EPacketTypes} from '../shared';

/**
 * Sent from the server to a device when it becomes the master, see MasterAccessHelper. The device sends the token in
 * IRegisterMasterPacket.masterToken when it registers again, so that it gets back in without the PIN, and hands it to
 * extension pages that want to prove to their own server that they are the master's. It stays valid until another
 * device becomes the master or the server restarts; a device that registers with it keeps it.
 */
export interface IMasterAccessPacket extends IGamePacket {
    packetType: EPacketTypes.MASTER_ACCESS;
    token: string;
}
