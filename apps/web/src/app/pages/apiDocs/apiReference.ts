export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export interface OpenApiSchema {
  $ref?: string;
  type?: string;
  format?: string;
  nullable?: boolean;
  enum?: unknown[];
  default?: unknown;
  items?: OpenApiSchema;
  allOf?: OpenApiSchema[];
  properties?: Record<string, OpenApiSchema>;
  required?: string[];
  additionalProperties?: OpenApiSchema | boolean;
}

interface OpenApiMedia {
  schema?: OpenApiSchema;
}

interface OpenApiParameter {
  name: string;
  in: string;
  required?: boolean;
  schema?: OpenApiSchema;
}

export interface OpenApiOperation {
  tags?: string[];
  summary?: string;
  parameters?: OpenApiParameter[];
  requestBody?: { content?: Record<string, OpenApiMedia> };
  responses: Record<string, { description?: string; content?: Record<string, OpenApiMedia> }>;
  security?: Record<string, string[]>[];
}

export interface OpenApiDocument {
  openapi: string;
  info: { title: string; version: string };
  paths: Record<string, Partial<Record<HttpMethod, OpenApiOperation>>>;
  components: { schemas: Record<string, OpenApiSchema> };
}

export const API_GROUP_IDS = [
  'nights',
  'nightMovies',
  'groups',
  'lists',
  'library',
  'catalog',
  'profiles',
  'notifications',
  'yearReview',
  'account',
  'service',
] as const;

export type ApiGroupId = (typeof API_GROUP_IDS)[number];

const GROUP_TAGS: Record<ApiGroupId, readonly string[]> = {
  account: ['Auth', 'PasskeyAuth', 'Passkeys', 'TwoFactor'],
  profiles: ['Users', 'Avatars', 'Banners'],
  nights: ['Events', 'EventLive', 'MovieNights', 'Recaps', 'IdeaSuggestions'],
  nightMovies: ['EventMovies'],
  groups: ['FriendGroups', 'FriendGroupWatchlist', 'FriendGroupAvailabilityPoll'],
  lists: ['MovieLists', 'SavedLists', 'PublicLists'],
  library: ['Watched', 'Watchlist', 'Letterboxd'],
  catalog: ['MoviesSearch', 'MoviesShowcase', 'People', 'Posters', 'Search'],
  notifications: ['Notifications'],
  yearReview: ['YearReviews'],
  service: ['Health', 'UsageCounts'],
};

const INTERNAL_TAGS = new Set(['Scheduler', 'KofiWebhook']);
const VERSION_PREFIX = '/api/v1';
const HEALTH_PREFIX = '/health';
const METHODS: readonly HttpMethod[] = ['get', 'post', 'put', 'patch', 'delete'];
const JSON_MEDIA = 'application/json';
const REF_PREFIX = '#/components/schemas/';
export const SESSION_COOKIE = 'moviepicker_auth';

export interface ApiParameter {
  name: string;
  location: string;
  type: string;
  required: boolean;
}

export interface ApiResponse {
  status: string;
  schemaName: string | undefined;
  type: string | undefined;
}

export interface ApiOperation {
  key: string;
  method: HttpMethod;
  path: string;
  displayPath: string;
  summary: string;
  requiresSession: boolean;
  parameters: ApiParameter[];
  requestBodySchemaName: string | undefined;
  responses: ApiResponse[];
  tryable: boolean;
}

export interface ApiGroup {
  id: ApiGroupId;
  operations: ApiOperation[];
}

export interface SchemaField {
  name: string;
  type: string;
  required: boolean;
  nullable: boolean;
  opens: string | undefined;
}

type Schemas = OpenApiDocument['components']['schemas'];

function groupOf(tag: string | undefined): ApiGroupId | undefined {
  return API_GROUP_IDS.find((id) => tag !== undefined && GROUP_TAGS[id].includes(tag));
}

function isPublicPath(path: string): boolean {
  return (
    path.startsWith(`${VERSION_PREFIX}/`) ||
    path === HEALTH_PREFIX ||
    path.startsWith(`${HEALTH_PREFIX}/`)
  );
}

function refName(ref: string): string {
  return ref.startsWith(REF_PREFIX) ? ref.slice(REF_PREFIX.length) : ref;
}

function unwrap(schema: OpenApiSchema): OpenApiSchema {
  return schema.allOf?.length === 1 && schema.allOf[0] ? unwrap(schema.allOf[0]) : schema;
}

function referencedName(schema: OpenApiSchema | undefined): string | undefined {
  if (!schema) return undefined;
  const plain = unwrap(schema);
  return plain.$ref ? refName(plain.$ref) : undefined;
}

function quoted(value: unknown): string {
  return typeof value === 'string' ? `"${value}"` : String(value);
}

export function typeLabel(schema: OpenApiSchema, schemas: Schemas): string {
  const plain = unwrap(schema);
  if (plain.$ref) {
    const name = refName(plain.$ref);
    const target = schemas[name];
    return target?.enum ? target.enum.map(quoted).join(' | ') : name;
  }
  if (plain.enum) return plain.enum.map(quoted).join(' | ');
  if (plain.type === 'array')
    return `array<${plain.items ? typeLabel(plain.items, schemas) : 'unknown'}>`;
  const base =
    plain.format && plain.type === 'string'
      ? `${plain.type} (${plain.format})`
      : (plain.type ?? 'object');
  if (plain.default === undefined) return base;
  const defaultValue =
    typeof plain.default === 'string' ? plain.default : JSON.stringify(plain.default);
  return `${base} = ${defaultValue}`;
}

function openableName(schema: OpenApiSchema, schemas: Schemas): string | undefined {
  const plain = unwrap(schema);
  const name = referencedName(plain.type === 'array' && plain.items ? plain.items : plain);
  return name && schemas[name]?.properties ? name : undefined;
}

export function schemaFields(name: string, schemas: Schemas): SchemaField[] {
  const schema = schemas[name];
  const required = new Set(schema?.required ?? []);
  return Object.entries(schema?.properties ?? {}).map(([field, property]) => ({
    name: field,
    type: typeLabel(property, schemas),
    required: required.has(field),
    nullable: unwrap(property).nullable === true || property.nullable === true,
    opens: openableName(property, schemas),
  }));
}

function jsonSchemaOf(
  content: Record<string, OpenApiMedia> | undefined
): OpenApiSchema | undefined {
  return content?.[JSON_MEDIA]?.schema;
}

function toOperation(
  path: string,
  method: HttpMethod,
  operation: OpenApiOperation,
  schemas: Schemas
): ApiOperation {
  const requiresSession = (operation.security ?? []).some(
    (requirement) => 'session' in requirement
  );
  const responses = Object.entries(operation.responses)
    .filter(([status]) => status !== '500')
    .map(([status, response]) => {
      const schema = jsonSchemaOf(response.content);
      return {
        status,
        schemaName: referencedName(schema),
        type: schema ? typeLabel(schema, schemas) : undefined,
      };
    });
  const answersJson = jsonSchemaOf(operation.responses['200']?.content) !== undefined;
  return {
    key: `${method.toUpperCase()} ${path}`,
    method,
    path,
    displayPath: path.startsWith(`${VERSION_PREFIX}/`) ? path.slice(VERSION_PREFIX.length) : path,
    summary: operation.summary ?? '',
    requiresSession,
    parameters: (operation.parameters ?? [])
      .filter((parameter) => parameter.in === 'path' || parameter.in === 'query')
      .map((parameter) => ({
        name: parameter.name,
        location: parameter.in,
        type: parameter.schema ? typeLabel(parameter.schema, schemas) : 'string',
        required: parameter.required === true,
      })),
    requestBodySchemaName: referencedName(jsonSchemaOf(operation.requestBody?.content)),
    responses,
    tryable: method === 'get' && !requiresSession && answersJson,
  };
}

export function buildApiReference(contract: OpenApiDocument): ApiGroup[] {
  const groups = new Map<ApiGroupId, ApiOperation[]>(API_GROUP_IDS.map((id) => [id, []]));
  for (const [path, item] of Object.entries(contract.paths)) {
    if (!isPublicPath(path)) continue;
    for (const method of METHODS) {
      const operation = item[method];
      const tag = operation?.tags?.[0];
      const group = groupOf(tag);
      if (!operation || !group || (tag && INTERNAL_TAGS.has(tag))) continue;
      groups.get(group)?.push(toOperation(path, method, operation, contract.components.schemas));
    }
  }
  return API_GROUP_IDS.map((id) => ({ id, operations: groups.get(id) ?? [] }));
}

export function matchesQuery(operation: ApiOperation, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    operation.method,
    operation.path,
    operation.summary,
    operation.requestBodySchemaName ?? '',
    ...operation.responses.map((response) => response.schemaName ?? ''),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(needle);
}

export function requestUrl(
  base: string,
  operation: ApiOperation,
  values: Record<string, string>
): string {
  const path = operation.path
    .split('/')
    .map((segment) => {
      const isPlaceholder = segment.startsWith('{') && segment.endsWith('}');
      const value = isPlaceholder ? values[segment.slice(1, -1)]?.trim() : undefined;
      return value ? encodeURIComponent(value) : segment;
    })
    .join('/');
  const query = new URLSearchParams();
  for (const parameter of operation.parameters) {
    const value = values[parameter.name]?.trim();
    if (parameter.location === 'query' && value) query.append(parameter.name, value);
  }
  const search = query.toString();
  const suffix = search ? `?${search}` : '';
  return `${base.replace(/\/$/, '')}${path}${suffix}`;
}

export function curlCommand(base: string, operation: ApiOperation): string {
  const url = `"${requestUrl(base, operation, {})}"`;
  const first =
    operation.method === 'get' ? `curl ${url}` : `curl -X ${operation.method.toUpperCase()} ${url}`;
  const options = [
    operation.requiresSession ? `-b "${SESSION_COOKIE}=<session>"` : undefined,
    ...(operation.requestBodySchemaName
      ? ['-H "Content-Type: application/json"', "-d '{ ... }'"]
      : []),
  ].filter((option): option is string => option !== undefined);
  return [first, ...options.map((option) => `  ${option}`)].join(' \\\n');
}
