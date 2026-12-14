import { HttpResponse, type RequestHandler } from 'msw';
import { setupServer } from 'msw/node';
import { ambientHandlers } from './ambientHandlers';

export const server = setupServer(...ambientHandlers);

const unhandledRequests: string[] = [];

function describeFrame(protocol: string, data: unknown): string {
  const request =
    typeof data === 'object' && data !== null && 'request' in data ? data.request : undefined;
  return request instanceof Request ? `${request.method} ${request.url}` : `${protocol} frame`;
}

export function listenFailingUnhandledRequests(): void {
  server.listen({
    onUnhandledFrame({ frame }) {
      const description = describeFrame(frame.protocol, frame.data);
      unhandledRequests.push(description);
      throw HttpResponse.error();
    },
  });
}

export function setBaseHandlers(...handlers: RequestHandler[]): void {
  server.resetHandlers(...handlers, ...ambientHandlers);
}

export function takeUnhandledRequests(): string[] {
  return unhandledRequests.splice(0);
}
