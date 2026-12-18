import {fakeAsync, TestBed, tick} from '@angular/core/testing';
import {AbstractLoggerService} from '../../../../shared/services/abstract-logger.service';
import {ConfigService} from './config.service';
import {WebSocketSubject} from 'rxjs/webSocket';

import { WebSocketService } from './web-socket.service';
import {EPacketTypes, IWebSocketMessage} from '../../../../shared/shared';

// stands in for a connection to the server and records what is sent over it
class FakeConnection {
  public sent: IWebSocketMessage[] = [];

  public next(message: IWebSocketMessage): void {
    this.sent.push(message);
  }
}

describe('WebSocketService', () => {
  let service: WebSocketService;
  // the private parts that connect() and onConnectionLost() drive
  let internals: {
    onOpened: (subject: WebSocketSubject<IWebSocketMessage>) => void;
    onConnectionLost: (address: string, wasOpen: boolean) => void;
    waitForNextConnection: () => void;
  };

  const open = (connection: FakeConnection): void =>
    internals.onOpened(connection as unknown as WebSocketSubject<IWebSocketMessage>);

  beforeEach(() => {
    // no real connection to a server
    spyOn(WebSocketService.prototype as unknown as {connect: () => void}, 'connect');
    TestBed.configureTestingModule({});
    service = TestBed.inject(WebSocketService);
    internals = service as unknown as typeof internals;
  });

  it('[CU0205] should be created', () => {
    expect(service).toBeTruthy();
  });

  it('[CU0002] reports the current connection and changes only when a connection opens or is lost', fakeAsync(() => {
    const logError = spyOn(AbstractLoggerService, 'error');
    const connected: boolean[] = [];
    service.observeConnected().subscribe(value => connected.push(value));
    open(new FakeConnection());
    const later: boolean[] = [];
    service.observeConnected().subscribe(value => later.push(value));
    const retry = Number(ConfigService.get().server.retryIntervalInMS);
    internals.onConnectionLost('test', true);
    tick(retry);
    internals.onConnectionLost('test', false);
    tick(retry);
    open(new FakeConnection());
    expect(logError).toHaveBeenCalledTimes(2);
    for (const [message] of logError.calls.allArgs()) {
      expect(message).toContain('Retry in ' + retry + ' milliseconds');
    }
    expect(connected).toEqual([false, true, false, true]);
    expect(later).toEqual([true, false, true]);
  }));

  it('[CU0206] sends what waited for the first connection once it is made', async () => {
    const sending = service.send({packetType: EPacketTypes.REGISTER_MASTER});
    const connection = new FakeConnection();
    open(connection);
    await sending;
    expect(connection.sent.map(message => message.packetType)).toEqual([EPacketTypes.REGISTER_MASTER]);
  });

  it('[CU0207] sends what the reconnect handlers send before what waited for the connection', async () => {
    open(new FakeConnection());
    service.observeReconnects().subscribe(() => service.send({packetType: EPacketTypes.REGISTER_MASTER}));

    // the connection is lost, and the master starts the game meanwhile
    internals.waitForNextConnection();
    const waiting = service.send({packetType: EPacketTypes.SETUP_GAME});
    const connection = new FakeConnection();
    open(connection);
    await waiting;

    expect(connection.sent.map(message => message.packetType))
      .toEqual([EPacketTypes.REGISTER_MASTER, EPacketTypes.SETUP_GAME]);
  });
});
