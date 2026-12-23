import {EPacketTypes, IWebSocketMessage} from '../shared'

export interface IGamePacket extends IWebSocketMessage {
    navigation?: import('./IRound').INavigationContext;
    packetType: EPacketTypes
};
