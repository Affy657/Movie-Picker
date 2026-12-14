import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { server, setBaseHandlers, takeUnhandledRequests } from './server';

const API = 'http://127.0.0.1:3999/api/v1';

describe('the shared test server', () => {
  it('fails a request that no handler answers and remembers it for the test', async () => {
    await expect(fetch(`${API}/nothing-mocked-here?page=2`)).rejects.toThrow();

    expect(takeUnhandledRequests()).toEqual([`GET ${API}/nothing-mocked-here?page=2`]);
    expect(takeUnhandledRequests()).toEqual([]);
  });

  it('answers with the handlers a test adds', async () => {
    server.use(http.get(`${API}/answered`, () => new HttpResponse(null, { status: 204 })));

    const response = await fetch(`${API}/answered`);

    expect(response.status).toBe(204);
    expect(takeUnhandledRequests()).toEqual([]);
  });

  it('forgets the handlers of the previous test', async () => {
    await expect(fetch(`${API}/answered`)).rejects.toThrow();

    expect(takeUnhandledRequests()).toEqual([`GET ${API}/answered`]);
  });

  it('keeps the base handlers of a file across tests', async () => {
    setBaseHandlers(http.get(`${API}/base`, () => new HttpResponse(null, { status: 204 })));
    server.resetHandlers();

    const response = await fetch(`${API}/base`);

    expect(response.status).toBe(204);
  });
});
