import {setTimeout as delay} from 'node:timers/promises';
import type {FullConfig} from '@playwright/test';

async function expectStatus(url: URL, status: number): Promise<void> {
  const response = await fetch(url, {signal: AbortSignal.timeout(2_000)});
  await response.body?.cancel();
  if (response.status !== status) throw new Error(`expected HTTP ${status}, got ${response.status}`);
}

async function checkWebSocket(url: URL): Promise<void> {
  url.protocol = 'ws:';
  const socket = new WebSocket(url);
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = AbortSignal.timeout(2_000);
      socket.addEventListener('open', () => resolve(), {once: true});
      socket.addEventListener('error', () => reject(new Error('WebSocket handshake failed')), {once: true});
      timeout.addEventListener('abort', () => reject(new Error('WebSocket handshake timed out')), {once: true});
    });
  } finally {
    socket.close();
  }
}

export default async function waitForBuzzUI(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0].use.baseURL;
  const probes = [
    {name: 'UI', check: () => expectStatus(new URL('/master', baseURL), 200)},
    // The storage API requires a registered master, so 401 confirms that the router is reachable.
    {name: 'storage API', check: () => expectStatus(new URL('/storage/locations', baseURL), 401)},
    {name: 'game server', check: () => checkWebSocket(new URL('/ws', baseURL))},
  ];

  const deadline = Date.now() + 30_000;
  while (true) {
    const results = await Promise.allSettled(probes.map(probe => probe.check()));
    const failures = results.flatMap((result, index) =>
      result.status === 'rejected' ? [`${probes[index].name}: ${result.reason}`] : [],
    );
    if (failures.length === 0) return;
    if (Date.now() >= deadline) throw new Error(`BuzzUI did not start: ${failures.join(', ')}`);
    await delay(500);
  }
}
