import { describe, expect, it } from 'vitest';
import { createHostConnection } from './hostConnection';

function wire(fromHost = true) {
  const sent: unknown[] = [];
  let listener: (event: MessageEvent) => void = () => undefined;
  const connection = createHostConnection(
    { postMessage: (message) => sent.push(message) },
    { addEventListener: (_type, handler) => (listener = handler) },
    () => fromHost
  );
  const deliver = (data: unknown) => listener({ data } as MessageEvent);
  return { connection, sent, deliver };
}

describe('createHostConnection', () => {
  it('sends a request and resolves it with the answer of the host', async () => {
    const { connection, sent, deliver } = wire();

    const answer = connection.request('tools/call', { name: 'get_movie_night' });
    deliver({ jsonrpc: '2.0', id: 1, result: { ok: true } });

    await expect(answer).resolves.toEqual({ ok: true });
    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_movie_night' } },
    ]);
  });

  it('rejects a request the host refuses', async () => {
    const { connection, deliver } = wire();

    const answer = connection.request('ui/open-link');
    deliver({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'Link opening denied' } });

    await expect(answer).rejects.toThrow('Link opening denied');
  });

  it('passes the notifications of the host to their handler', () => {
    const { connection, deliver } = wire();
    const seen: unknown[] = [];
    connection.onNotification('ui/notifications/tool-result', (params) => seen.push(params));

    deliver({ jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: { a: 1 } });
    deliver({ jsonrpc: '2.0', method: 'ui/notifications/unknown', params: {} });

    expect(seen).toEqual([{ a: 1 }]);
  });

  it('answers the requests of the host, and says when it does not know one', () => {
    const { connection, sent, deliver } = wire();
    connection.onRequest('ui/resource-teardown', () => undefined);

    deliver({ jsonrpc: '2.0', id: 'a', method: 'ui/resource-teardown', params: {} });
    deliver({ jsonrpc: '2.0', id: 'b', method: 'ui/other' });

    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 'a', result: {} },
      { jsonrpc: '2.0', id: 'b', error: { code: -32601, message: 'Method not found' } },
    ]);
  });

  it('sends notifications without an id', () => {
    const { connection, sent } = wire();

    connection.notify('ui/notifications/initialized');

    expect(sent).toEqual([{ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} }]);
  });

  it('ignores messages from elsewhere, other formats and unknown answers', async () => {
    const outsider = wire(false);
    const answer = outsider.connection.request('ping');
    outsider.deliver({ jsonrpc: '2.0', id: 1, result: 'forged' });

    const { connection, deliver } = wire();
    const seen: unknown[] = [];
    connection.onNotification('x', (params) => seen.push(params));
    deliver('x');
    deliver({ method: 'x' });
    deliver({ jsonrpc: '2.0', id: 42, result: {} });
    deliver({ jsonrpc: '2.0', result: {} });

    expect(seen).toEqual([]);
    await expect(Promise.race([answer, Promise.resolve('pending')])).resolves.toBe('pending');
  });
});
