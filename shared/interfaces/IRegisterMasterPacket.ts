import {IGamePacket} from './IGamePacket';
import {EPacketTypes} from '../enums/EPacketTypes'

export interface IRegisterMasterPacket extends IGamePacket {
    packetType: EPacketTypes.REGISTER_MASTER;
    /**
     * The master's clock (Date.now()). The box has no battery-backed clock and no internet to set it, so the server
     * takes the time it saves games with from the master.
     */
    clientTime?: number;
    /**
     * Identifies the device across reloads. A master that lost its connection gets back into its running game by
     * itself; any other device has to take over.
     */
    masterId?: string;
    /**
     * Whether to take over from the master that is connected, instead of being refused. The server tells that master
     * with a MASTER_TAKEN_OVER packet and closes its connection; a running game goes on with the new master.
     */
    takeOver?: boolean;
    /**
     * The master PIN the user entered, if the box has one (MASTER_PIN, see MasterAccessHelper). Only needed when the
     * device has no valid masterToken and doesn't run on the box itself.
     */
    pin?: string;
    /**
     * The token of an earlier IMasterAccessPacket, which stands in for the PIN
     */
    masterToken?: string;
}
