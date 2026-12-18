import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Bot } from 'lucide-react';
import {
  assistantServerUrl,
  fetchAssistantConnections,
  revokeAssistantConnection,
  type AssistantConnection,
} from '@/features/auth/api/assistantApi';
import { formatSignInDate } from '@/features/auth/utils/sessionDevice';
import { ROUTES } from '@/app/routes';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import { copyTextToClipboard } from '@/shared/utils/copyTextToClipboard';
import { formatRelativeTime } from '@/shared/utils/formatRelativeTime';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import Chip from '@/shared/components/Chip';
import InlineError from '@/shared/components/InlineError';
import { Skeleton } from '@/shared/components/Skeleton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import styles from './AssistantConnectionsCard.module.css';

const TITLE_ID = 'assistant-connections-title';

function ConnectionRow({
  connection,
  busy,
  onRevoke,
}: Readonly<{ connection: AssistantConnection; busy: boolean; onRevoke: () => void }>) {
  const { t, locale } = useTranslation();
  return (
    <div className={sharedStyles.row}>
      <Bot size={ICON_SIZE.xl} aria-hidden className={sharedStyles.rowIcon} />
      <div className={sharedStyles.rowMain}>
        <p className={`${sharedStyles.rowLabel} ${styles.name}`}>
          <span>{connection.clientName}</span>
          <Chip tone={connection.canAct ? 'primary' : 'muted'} size="sm">
            {t(
              connection.canAct
                ? 'auth.account.assistantsReadAndAct'
                : 'auth.account.assistantsReadOnly'
            )}
          </Chip>
        </p>
        <p className={sharedStyles.rowSub}>
          {t('auth.account.assistantsAuthorizedOn', {
            date: formatSignInDate(connection.connectedAt, locale),
            when: formatRelativeTime(connection.lastUsedAt, locale),
          })}
        </p>
      </div>
      <Button
        type="button"
        size="sm"
        disabled={busy}
        aria-label={t('auth.account.assistantsRevokeAriaLabel', { name: connection.clientName })}
        onClick={onRevoke}
      >
        {t('auth.account.assistantsRevokeButton')}
      </Button>
    </div>
  );
}

function ServerAddress() {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const address = assistantServerUrl();
  return (
    <div className={styles.address}>
      <div className={styles.addressText}>
        <p className={styles.addressLabel}>{t('auth.account.assistantsServerLabel')}</p>
        <code className={styles.addressValue}>{address}</code>
        <Link to={ROUTES.assistants} className={styles.guideLink}>
          {t('auth.account.assistantsGuideLink')}
        </Link>
      </div>
      <Button
        type="button"
        size="sm"
        onClick={() => {
          void copyTextToClipboard(address).then(setCopied);
        }}
      >
        {t(copied ? 'auth.account.assistantsCopied' : 'auth.account.assistantsCopy')}
      </Button>
    </div>
  );
}

export default function AssistantConnectionsCard() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const connectionsQuery = useQuery({
    queryKey: queryKeys.auth.assistantConnections,
    queryFn: fetchAssistantConnections,
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const connections = connectionsQuery.data ?? [];

  const revoke = async (connection: AssistantConnection) => {
    const name = connection.clientName;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      await revokeAssistantConnection(connection.id);
      setNotice(t('auth.account.assistantsRevoked', { name }));
    } catch {
      setFailure(t('auth.account.assistantsRevokeError', { name }));
    } finally {
      setBusy(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.auth.assistantConnections });
    }
  };

  return (
    <Card
      as="section"
      aria-labelledby={TITLE_ID}
      padding="none"
      elevation="sm"
      className={sharedStyles.card}
    >
      <p className={sharedStyles.cardTitle} id={TITLE_ID}>
        <span>{t('auth.account.assistantsTitle')}</span>
      </p>

      {connectionsQuery.isPending && (
        <div className={sharedStyles.row}>
          <Skeleton variant="block" width={ICON_SIZE.xl} height={ICON_SIZE.xl} />
          <div className={sharedStyles.rowMain}>
            <Skeleton variant="text" width="40%" />
            <Skeleton variant="text" width="62%" className={styles.skeletonLine} />
          </div>
        </div>
      )}

      {connectionsQuery.isError && (
        <InlineError
          className={styles.loadError}
          message={t('auth.account.assistantsLoadError')}
          retryLabel={t('common.retry')}
          onRetry={() => void connectionsQuery.refetch()}
        />
      )}

      {connectionsQuery.isSuccess && connections.length === 0 && (
        <p className={styles.empty}>{t('auth.account.assistantsEmpty')}</p>
      )}
      {connections.map((connection) => (
        <ConnectionRow
          key={connection.id}
          connection={connection}
          busy={busy}
          onRevoke={() => void revoke(connection)}
        />
      ))}
      <output className={styles.notice}>{notice}</output>
      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}

      <ServerAddress />
    </Card>
  );
}
