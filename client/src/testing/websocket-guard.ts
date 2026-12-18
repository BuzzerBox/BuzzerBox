// RxJS can turn a constructor error into a retry. Record attempts before throwing
// so even a caught error fails the spec at teardown.
export function guardWebSockets(target: Pick<typeof globalThis, 'WebSocket'>) {
  const original = target.WebSocket;
  let attempts = 0;
  target.WebSocket = new Proxy(original, {
    construct() {
      attempts++;
      throw new Error('Real WebSocket connections are disabled in client unit tests');
    }
  });

  return {
    verify(): void {
      const count = attempts;
      attempts = 0;
      if (count) {
        throw new Error('Unexpected WebSocket connection attempts: ' + count);
      }
    },
    restore(): void {
      target.WebSocket = original;
    }
  };
}
