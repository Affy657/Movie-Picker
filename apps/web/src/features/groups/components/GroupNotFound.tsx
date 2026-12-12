import { Link } from 'react-router';
import { Users } from 'lucide-react';
import { buttonClass } from '@/shared/components/Button';
import ErrorState from '@/shared/components/ErrorState';
import PageLayout from '@/shared/components/PageLayout';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';

export default function GroupNotFound() {
  const { t } = useTranslation();
  return (
    <PageLayout>
      <ErrorState
        icon={<Users size={ICON_SIZE['4xl']} />}
        title={t('groups.page.notFoundTitle')}
        message={t('groups.page.notFoundMessage')}
        actions={
          <Link to={ROUTES.groups} className={buttonClass({ variant: 'primary' })}>
            {t('groups.page.back')}
          </Link>
        }
      />
    </PageLayout>
  );
}
