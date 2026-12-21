type RpcError = { code: number; message: string };

type RpcMessage = {
  jsonrpc: '2.0';
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: RpcError;
};

export type HostPort = { postMessage: (message: unknown, targetOrigin: string) => void };

export type MessageSource = {
  addEventListener: (type: 'message', listener: (event: MessageEvent) => void) => void;
};

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

export type HostConnection = {
  request: (method: string, params?: unknown) => Promise<unknown>;
  notify: (method: string, params?: unknown) => void;
  onNotification: (method: string, handler: (params: unknown) => void) => void;
  onRequest: (method: string, handler: (params: unknown) => unknown) => void;
};

const isRpcMessage = (value: unknown): value is RpcMessage =>
  typeof value === 'object' && value !== null && (value as RpcMessage).jsonrpc === '2.0';

export function createHostConnection(
  host: HostPort,
  source: MessageSource,
  isFromHost: (event: MessageEvent) => boolean
): HostConnection {
  let nextId = 1;
  const pending = new Map<number | string, Pending>();
  const notificationHandlers = new Map<string, (params: unknown) => void>();
  const requestHandlers = new Map<string, (params: unknown) => unknown>();

  const send = (message: RpcMessage) => host.postMessage(message, '*');

  const answer = (message: RpcMessage & { method: string }) => {
    const handler = requestHandlers.get(message.method);
    if (handler) send({ jsonrpc: '2.0', id: message.id, result: handler(message.params) ?? {} });
    else
      send({
        jsonrpc: '2.0',
        id: message.id,
        error: { code: -32601, message: 'Method not found' },
      });
  };

  const settle = (message: RpcMessage) => {
    const waiting = message.id === undefined ? undefined : pending.get(message.id);
    if (!waiting || message.id === undefined) return;
    pending.delete(message.id);
    if (message.error) waiting.reject(new Error(message.error.message));
    else waiting.resolve(message.result);
  };

  source.addEventListener('message', (event) => {
    if (!isFromHost(event) || !isRpcMessage(event.data)) return;
    const message = event.data;
    if (typeof message.method === 'string') {
      if (message.id === undefined) notificationHandlers.get(message.method)?.(message.params);
      else answer({ ...message, method: message.method });
      return;
    }
    settle(message);
  });

  return {
    request: (method, params) =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        send({ jsonrpc: '2.0', id, method, params: params ?? {} });
      }),
    notify: (method, params) => send({ jsonrpc: '2.0', method, params: params ?? {} }),
    onNotification: (method, handler) => {
      notificationHandlers.set(method, handler);
    },
    onRequest: (method, handler) => {
      requestHandlers.set(method, handler);
    },
  };
}
