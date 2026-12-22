import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ROUTES } from '@/app/routes';
import { usePasskeySignIn } from '@/features/auth/passkeys/usePasskeySignIn';
import { ApiError, getErrorMessage } from '@/shared/api/apiError';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';

const REAUTHENTICATION_REQUIRED = 'reauthentication_required';

const VIEWS_A_DECISION_CHANGES = [
  queryKeys.admin.reports,
  queryKeys.admin.failedNotifications,
  queryKeys.admin.accountsAll,
  queryKeys.admin.audit,
] as const;

const STALE_VIEW_STATUSES: ReadonlySet<number | undefined> = new Set([404, 409]);

function showsAStaleView(error: unknown): boolean {
  return ApiError.is(error) && STALE_VIEW_STATUSES.has(error.code);
}

function asksForAFreshPasskey(error: unknown): boolean {
  return ApiError.is(error) && error.reason === REAUTHENTICATION_REQUIRED;
}

export type AdminWriteStatus = {
  pending: boolean;
  error: string | null;
  needsPasskey: boolean;
  passkey: ReturnType<typeof usePasskeySignIn>;
};

export function useAdminWrite<Input>(
  write: (input: Input) => Promise<void>,
  onDone: () => void,
  onFailed?: (problem: string) => void
) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const readTheViewsAgain = useCallback(() => {
    for (const queryKey of VIEWS_A_DECISION_CHANGES) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [queryClient]);
  const mutation = useMutation({
    mutationFn: write,
    onSuccess: () => {
      readTheViewsAgain();
      onDone();
    },
    onError: (error) => {
      if (showsAStaleView(error)) readTheViewsAgain();
      if (!asksForAFreshPasskey(error)) {
        onFailed?.(getErrorMessage(error, t('admin.decision.failed')));
      }
    },
  });
  const { reset } = mutation;
  const reopenActions = useCallback(() => {
    reset();
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.session });
  }, [queryClient, reset]);
  const passkey = usePasskeySignIn(ROUTES.admin, false, reopenActions);
  const needsPasskey = asksForAFreshPasskey(mutation.error);

  return {
    submit: mutation.mutate,
    pending: mutation.isPending,
    error:
      mutation.isError && !needsPasskey
        ? getErrorMessage(mutation.error, t('admin.decision.failed'))
        : null,
    needsPasskey,
    passkey,
  };
}
