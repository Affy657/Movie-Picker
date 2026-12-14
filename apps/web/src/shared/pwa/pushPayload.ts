export type PushedNotification = {
  title: string;
  body: string;
  tag: string | undefined;
  url: string | undefined;
};

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function readPushedNotification(payload: unknown): PushedNotification | null {
  if (!isRecord(payload)) return null;
  const declarative = isRecord(payload.notification) ? payload.notification : undefined;
  const title = optionalString(payload.title) ?? optionalString(declarative?.title);
  if (title === undefined) return null;
  return {
    title,
    body: optionalString(payload.body) ?? optionalString(declarative?.body) ?? '',
    tag: optionalString(payload.tag) ?? optionalString(declarative?.tag),
    url: optionalString(payload.url) ?? optionalString(declarative?.navigate),
  };
}
