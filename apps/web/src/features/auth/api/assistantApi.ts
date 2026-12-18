import { apiBaseUrl, apiPath, fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';

export type AssistantAuthorization = ApiSchemas['AssistantAuthorizationResponse'];
export type AssistantConnection = ApiSchemas['AssistantConnectionResponse'];

export function assistantServerUrl(): string {
  return `${apiBaseUrl()}/mcp`;
}

export function fetchAssistantAuthorization(requestId: string): Promise<AssistantAuthorization> {
  return fetchApi<AssistantAuthorization>(apiPath('assistant-authorizations', requestId));
}

export async function approveAssistantAuthorization(
  requestId: string,
  allowActions: boolean
): Promise<string> {
  const decision = await fetchApi<ApiSchemas['AssistantAuthorizationDecisionResponse']>(
    apiPath('assistant-authorizations', requestId, 'approve'),
    {
      method: 'POST',
      body: JSON.stringify({
        allowActions,
      } satisfies ApiSchemas['ApproveAssistantAuthorizationRequest']),
    }
  );
  return decision.redirectUrl;
}

export async function denyAssistantAuthorization(requestId: string): Promise<string> {
  const decision = await fetchApi<ApiSchemas['AssistantAuthorizationDecisionResponse']>(
    apiPath('assistant-authorizations', requestId, 'deny'),
    { method: 'POST' }
  );
  return decision.redirectUrl;
}

export async function fetchAssistantConnections(): Promise<AssistantConnection[]> {
  const list = await fetchApi<ApiSchemas['AssistantConnectionListResponse']>(
    apiPath('users', 'me', 'assistant-connections')
  );
  return list.items;
}

export async function revokeAssistantConnection(connectionId: string): Promise<void> {
  await fetchApi(apiPath('users', 'me', 'assistant-connections', connectionId), {
    method: 'DELETE',
  });
}
