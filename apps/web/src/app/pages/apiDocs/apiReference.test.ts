import { describe, expect, it } from 'vitest';
import publishedContractSource from '../../../../public/openapi-v1.json?raw';
import {
  API_GROUP_IDS,
  buildApiReference,
  curlCommand,
  exampleJson,
  matchesQuery,
  requestUrl,
  schemaFields,
  typeLabel,
  type ApiOperation,
  type OpenApiDocument,
} from './apiReference';

const publishedContract = JSON.parse(publishedContractSource) as OpenApiDocument;

const contract: OpenApiDocument = {
  openapi: '3.0.4',
  info: { title: 'Movie Picker API', version: 'v1' },
  paths: {
    '/api/v1/movies/search': {
      get: {
        tags: ['MoviesSearch'],
        summary: 'Search movies and series by title and filters',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, example: 'dune' },
          { name: 'includeSeries', in: 'query', schema: { type: 'boolean', default: false } },
        ],
        responses: {
          '200': {
            description: 'OK',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/MovieSearchListResponse' },
              },
            },
          },
          '429': {
            description: 'Too Many Requests',
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ApiErrorResponse' } },
            },
            'x-error-reasons': ['rate_limited'],
          },
        },
      },
    },
    '/api/v1/events': {
      post: {
        tags: ['Events'],
        summary: 'Create a movie night',
        requestBody: {
          content: {
            'application/json': {
              schema: { allOf: [{ $ref: '#/components/schemas/CreateEventRequest' }] },
            },
          },
        },
        responses: { '201': { description: 'Created' } },
        security: [{ session: [] }],
      },
    },
    '/api/v1/events/{slug}/stream': {
      get: {
        tags: ['EventLive'],
        summary: 'Follow a movie night in real time (server-sent events)',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': {
            description: 'OK',
            content: { 'text/event-stream': { schema: { type: 'string' } } },
          },
        },
      },
    },
    '/api/v1/scheduler/event-reminders': {
      post: {
        tags: ['Scheduler'],
        summary: 'Send the movie night reminders (scheduler)',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness probe',
        responses: {
          '200': {
            description: 'OK',
            content: { 'application/json': { schema: { type: 'object' } } },
          },
        },
      },
    },
    '/': {
      get: { tags: ['MoviePicker.Api'], summary: 'List the API entry points', responses: {} },
    },
  },
  components: {
    schemas: {
      MovieSearchListResponse: {
        type: 'object',
        required: ['items', 'watchProvidersRegion'],
        properties: {
          items: { type: 'array', items: { $ref: '#/components/schemas/MovieSearchItemResponse' } },
          watchProvidersRegion: { type: 'string' },
        },
      },
      MovieSearchItemResponse: {
        type: 'object',
        required: ['id', 'mediaType', 'posterPath'],
        properties: {
          id: { type: 'integer', format: 'int32' },
          mediaType: { allOf: [{ $ref: '#/components/schemas/MovieMediaType' }] },
          posterPath: { type: 'string', nullable: true },
          note: { type: 'string' },
        },
      },
      MovieMediaType: { type: 'string', enum: ['movie', 'tv'] },
      CreateEventRequest: {
        type: 'object',
        required: ['title'],
        properties: { title: { type: 'string' } },
      },
      ApiErrorResponse: { type: 'object', properties: { error: { type: 'string' } } },
      CommentResponse: {
        type: 'object',
        properties: {
          postedAt: { type: 'string', format: 'date-time' },
          link: { type: 'string', format: 'uri', nullable: true },
          score: { type: 'number', format: 'double' },
          pinned: { type: 'boolean', default: false },
          tags: { type: 'object', additionalProperties: { type: 'string' } },
          replies: { type: 'array', items: { $ref: '#/components/schemas/CommentResponse' } },
        },
      },
    },
  },
};

function operation(key: string): ApiOperation {
  const found = buildApiReference(contract)
    .flatMap((group) => group.operations)
    .find((candidate) => candidate.key === key);
  if (!found) throw new Error(`missing ${key}`);
  return found;
}

describe('buildApiReference', () => {
  it('files every operation of the published contract in a group or among the internal routes', () => {
    const reference = buildApiReference(publishedContract);
    const shown = reference.flatMap((group) => group.operations).length;
    const all = Object.values(publishedContract.paths).flatMap((path) => Object.keys(path)).length;

    expect(reference.map((group) => group.id)).toEqual([...API_GROUP_IDS]);
    expect(reference.every((group) => group.operations.length > 0)).toBe(true);
    expect(all - shown).toBe(10);
  });

  it('hides the route only browsers call to report a content security policy violation', () => {
    const keys = buildApiReference(publishedContract)
      .flatMap((group) => group.operations)
      .map((candidate) => candidate.key);

    expect(keys).not.toContain('POST /api/v1/csp-reports');
  });

  it('hides the routes only the scheduler, webhooks and crawlers call', () => {
    const keys = buildApiReference(contract)
      .flatMap((group) => group.operations)
      .map((candidate) => candidate.key);

    expect(keys).not.toContain('POST /api/v1/scheduler/event-reminders');
    expect(keys).not.toContain('GET /');
    expect(keys).toContain('GET /health');
  });

  it('shows paths under the version prefix without it', () => {
    expect(operation('GET /api/v1/movies/search').displayPath).toBe('/movies/search');
    expect(operation('GET /health').displayPath).toBe('/health');
  });

  it('marks the operations that need the session cookie', () => {
    expect(operation('POST /api/v1/events').requiresSession).toBe(true);
    expect(operation('GET /api/v1/movies/search').requiresSession).toBe(false);
  });

  it('lets visitors try only public reads that answer JSON', () => {
    expect(operation('GET /api/v1/movies/search').tryable).toBe(true);
    expect(operation('GET /health').tryable).toBe(true);
    expect(operation('POST /api/v1/events').tryable).toBe(false);
    expect(operation('GET /api/v1/events/{slug}/stream').tryable).toBe(false);
  });

  it('reads the parameters, the request body and the responses', () => {
    const search = operation('GET /api/v1/movies/search');

    expect(search.parameters).toEqual([
      { name: 'q', location: 'query', type: 'string', required: false, example: 'dune' },
      {
        name: 'includeSeries',
        location: 'query',
        type: 'boolean = false',
        required: false,
        example: undefined,
      },
    ]);
    expect(search.responses.map((response) => response.status)).toEqual(['200', '429']);
    expect(search.responses[0]?.schemaName).toBe('MovieSearchListResponse');
    expect(operation('POST /api/v1/events').requestBodySchemaName).toBe('CreateEventRequest');
  });

  it('lists under each error status the reasons the API can answer with', () => {
    const search = operation('GET /api/v1/movies/search');

    expect(search.responses.find((response) => response.status === '429')?.reasons).toEqual([
      'rate_limited',
    ]);
    expect(search.responses.find((response) => response.status === '200')?.reasons).toEqual([]);
  });

  it('gives every operation an anchor made of its method and its path', () => {
    expect(operation('GET /api/v1/movies/search').anchor).toBe('get-movies-search');
    expect(operation('GET /api/v1/events/{slug}/stream').anchor).toBe('get-events-slug-stream');
    expect(operation('GET /health').anchor).toBe('get-health');

    const anchors = buildApiReference(publishedContract)
      .flatMap((group) => group.operations)
      .map((candidate) => candidate.anchor);
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  it('declares on the public catalog reads an example that the API answers', () => {
    const published = buildApiReference(publishedContract).flatMap((group) => group.operations);
    const search = published.find((candidate) => candidate.key === 'GET /api/v1/movies/search');
    const details = published.find(
      (candidate) => candidate.key === 'GET /api/v1/movies/tmdb/{tmdbId}/details'
    );

    expect(search?.parameters.find((parameter) => parameter.name === 'q')?.example).toBe('dune');
    expect(details?.parameters.find((parameter) => parameter.name === 'tmdbId')?.example).toBe(
      '438631'
    );
  });
});

describe('matchesQuery', () => {
  it('finds an operation by path, method, summary or schema, ignoring case', () => {
    const search = operation('GET /api/v1/movies/search');

    expect(matchesQuery(search, 'movies/search')).toBe(true);
    expect(matchesQuery(search, 'get')).toBe(true);
    expect(matchesQuery(search, 'TITLE and')).toBe(true);
    expect(matchesQuery(search, 'moviesearchlist')).toBe(true);
    expect(matchesQuery(search, 'RATE_LIMITED')).toBe(true);
    expect(matchesQuery(search, 'passkey')).toBe(false);
    expect(matchesQuery(search, '  ')).toBe(true);
  });
});

describe('typeLabel', () => {
  it('names references, arrays, closed values and defaults', () => {
    const schemas = contract.components.schemas;

    expect(typeLabel({ $ref: '#/components/schemas/MovieSearchItemResponse' }, schemas)).toBe(
      'MovieSearchItemResponse'
    );
    expect(typeLabel({ type: 'array', items: { type: 'integer' } }, schemas)).toBe(
      'array<integer>'
    );
    expect(typeLabel({ allOf: [{ $ref: '#/components/schemas/MovieMediaType' }] }, schemas)).toBe(
      '"movie" | "tv"'
    );
    expect(typeLabel({ type: 'string', format: 'date-time' }, schemas)).toBe('string (date-time)');
    expect(typeLabel({ type: 'object', additionalProperties: {} }, schemas)).toBe('object');
  });
});

describe('schemaFields', () => {
  it('lists the properties with their type, nullability and the schema to open', () => {
    const fields = schemaFields('MovieSearchItemResponse', contract.components.schemas);

    expect(fields).toEqual([
      { name: 'id', type: 'integer', required: true, nullable: false, opens: undefined },
      {
        name: 'mediaType',
        type: '"movie" | "tv"',
        required: true,
        nullable: false,
        opens: undefined,
      },
      { name: 'posterPath', type: 'string', required: true, nullable: true, opens: undefined },
      { name: 'note', type: 'string', required: false, nullable: false, opens: undefined },
    ]);
    expect(schemaFields('MovieSearchListResponse', contract.components.schemas)[0]).toEqual({
      name: 'items',
      type: 'array<MovieSearchItemResponse>',
      required: true,
      nullable: false,
      opens: 'MovieSearchItemResponse',
    });
  });
});

describe('exampleJson', () => {
  const schemas = contract.components.schemas;

  it('builds a response from the schema, with the first allowed value of a closed field', () => {
    expect(JSON.parse(exampleJson('MovieSearchListResponse', schemas))).toEqual({
      items: [{ id: 1, mediaType: 'movie', posterPath: 'string', note: 'string' }],
      watchProvidersRegion: 'string',
    });
  });

  it('follows the formats and defaults, and stops where a schema contains itself', () => {
    expect(JSON.parse(exampleJson('CommentResponse', schemas))).toEqual({
      postedAt: '2026-12-15T20:30:00Z',
      link: 'https://www.movie-picker.fr',
      score: 1.5,
      pinned: false,
      tags: {},
      replies: [null],
    });
  });

  it('indents the JSON for reading', () => {
    expect(exampleJson('CreateEventRequest', schemas)).toBe('{\n  "title": "string"\n}');
  });
});

describe('requestUrl and curlCommand', () => {
  const base = 'https://api.movie-picker.fr';

  it('fills the path, keeps only the query values given and encodes them', () => {
    const search = operation('GET /api/v1/movies/search');
    const live = operation('GET /api/v1/events/{slug}/stream');

    expect(requestUrl(base, search, { q: 'la haine', includeSeries: '' })).toBe(
      'https://api.movie-picker.fr/api/v1/movies/search?q=la+haine'
    );
    expect(requestUrl(base, live, { slug: 'soirée/1' })).toBe(
      'https://api.movie-picker.fr/api/v1/events/soir%C3%A9e%2F1/stream'
    );
    expect(requestUrl(base, live, {})).toBe(
      'https://api.movie-picker.fr/api/v1/events/{slug}/stream'
    );
  });

  it('writes a curl command with the method, the session cookie and the body when needed', () => {
    expect(curlCommand(base, operation('GET /api/v1/movies/search'))).toBe(
      'curl "https://api.movie-picker.fr/api/v1/movies/search?q=dune"'
    );
    expect(curlCommand(base, operation('POST /api/v1/events'))).toBe(
      [
        'curl -X POST "https://api.movie-picker.fr/api/v1/events" \\',
        '  -b "__session=<session>" \\',
        '  -H "Content-Type: application/json" \\',
        "  -d '{ ... }'",
      ].join('\n')
    );
  });
});
