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
  queryKeys.admin.accountsAll,
  queryKeys.admin.audit,
] as const;

export type AdminWriteStatus = {
  pending: boolean;
  error: string | null;
  needsPasskey: boolean;
  passkey: ReturnType<typeof usePasskeySignIn>;
};

export function useAdminWrite<Input>(write: (input: Input) => Promise<void>, onDone: () => void) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: write,
    onSuccess: () => {
      for (const queryKey of VIEWS_A_DECISION_CHANGES) {
        void queryClient.invalidateQueries({ queryKey });
      }
      onDone();
    },
  });
  const { reset } = mutation;
  const reopenActions = useCallback(() => {
    reset();
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.session });
  }, [queryClient, reset]);
  const passkey = usePasskeySignIn(ROUTES.admin, false, reopenActions);
  const needsPasskey =
    ApiError.is(mutation.error) && mutation.error.reason === REAUTHENTICATION_REQUIRED;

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
