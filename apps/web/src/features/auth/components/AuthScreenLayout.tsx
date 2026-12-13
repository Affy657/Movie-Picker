import type { ReactNode } from 'react';
import clsx from 'clsx';
import PageLayout from '@/shared/components/PageLayout';
import { authPageShellStyles } from '@/features/auth/components/AuthPageShell';

type AuthScreenLayoutProps = {
  backdrop?: ReactNode;
  children: ReactNode;
};

export default function AuthScreenLayout({ backdrop, children }: Readonly<AuthScreenLayoutProps>) {
  return (
    <PageLayout
      className={clsx(authPageShellStyles.layout, backdrop && authPageShellStyles.overBackdrop)}
    >
      {backdrop ? <div className={authPageShellStyles.backdrop}>{backdrop}</div> : null}
      <div className={authPageShellStyles.column}>{children}</div>
    </PageLayout>
  );
}
