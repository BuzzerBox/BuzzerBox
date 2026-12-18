import {webSocket} from 'rxjs/webSocket';
import {guardWebSockets} from './websocket-guard';

describe('WebSocket guard', () => {
  function setup() {
    const network = jasmine.createSpy('WebSocket');
    const target = {WebSocket: network as unknown as typeof WebSocket};
    const guard = guardWebSockets(target);
    return {network, target, guard};
  }

  it('[CU0293] blocks construction before reaching the network', () => {
    const {network, target, guard} = setup();
    expect(() => new target.WebSocket('ws://example.invalid')).toThrowError(/disabled/);
    expect(network).not.toHaveBeenCalled();
    guard.restore();
    expect(target.WebSocket).toBe(network);
  });

  it('[CU0294] reports attempts even when RxJS handles the connection error', () => {
    const {network, target, guard} = setup();
    const onError = jasmine.createSpy('onError');
    webSocket({url: 'ws://example.invalid', WebSocketCtor: target.WebSocket}).subscribe({error: onError});
    expect(onError).toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
    expect(() => guard.verify()).toThrowError(/attempts: 1/);
  });

  it('[CU0295] clears the attempt count after reporting a failed spec', () => {
    const {target, guard} = setup();
    expect(() => new target.WebSocket('ws://example.invalid')).toThrow();
    expect(() => guard.verify()).toThrowError(/attempts: 1/);
    expect(() => guard.verify()).not.toThrow();
  });
});
