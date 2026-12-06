import * as WebSocket from "ws";
import {WebSocketService} from "../services/web-socket.service";
import * as Uuid from 'uuid';
import {Observable, Subject} from "rxjs";
import {LoggerService} from "../services/logger.service";
import {IGamePacket, IWebSocketMessage} from "../../shared/shared";

type onDestroyCallback = () => void;

export class WebSocketConnection {
    private webSocketConnection: WebSocket;
    private wss: WebSocketService;
    private uuid: string;
    private onMessageSubject: Subject<IGamePacket>;
    private onCloseCallbacks: onDestroyCallback[];
    // see isFromBoxItself()
    private readonly fromBoxItself: boolean;
    private readonly remoteAddress: string;

    constructor(ws: WebSocket, remoteAddress = '', isFromBoxItself = false) {
        this.remoteAddress = remoteAddress;
        this.fromBoxItself = isFromBoxItself;
        this.webSocketConnection = ws;
        this.wss = WebSocketService.get();
        this.onMessageSubject = new Subject<IGamePacket>();
        // connection is up, let's add a simple simple event
        ws.on('message', m => {
            LoggerService.log(`Received packet: ${m}`);
            let packet: IGamePacket;
            try {
                packet = JSON.parse(m as string);
            } catch (e) {
                LoggerService.warn(`Ignoring a message that is not valid JSON: ${m}`);
                return;
            }
            if (packet == null || typeof packet !== 'object') {
                LoggerService.warn(`Ignoring a message that is not a packet: ${m}`);
                return;
            }
            this.onMessageSubject.next(packet);
        });
        ws.on('close', this.onClose.bind(this));
        this.uuid = Uuid.v4()
        this.onCloseCallbacks = [];
    }

    public send<T extends IWebSocketMessage>(message: T): void {
        this.wss.send(this.webSocketConnection, message);
    }

    public onMessage(): Observable<IGamePacket> {
        return this.onMessageSubject.asObservable();
    }

    /**
     * Whether the device runs on the box itself (its touch display), see WebSocketService.isFromBoxItself()
     */
    public isFromBoxItself(): boolean {
        return this.fromBoxItself;
    }

    /**
     * The device's address, e.g. to limit its attempts at the master PIN
     */
    public getRemoteAddress(): string {
        return this.remoteAddress;
    }

    public getUuid(): string {
        return this.uuid;
    }

    public addOnCloseCallback(onCloseCallback: onDestroyCallback): void {
        this.onCloseCallbacks.push(onCloseCallback);
    }

    private onClose(): void {
        for (const cb of this.onCloseCallbacks) {
            cb();
        }
        this.onCloseCallbacks = null;
        this.wss = null;
        this.webSocketConnection = null;
    }

    public close(): void {
        this.webSocketConnection.close();
    }
}
