import type { ReactNode } from 'react';
import clsx from 'clsx';
import { CalendarPlus, Download, ExternalLink } from 'lucide-react';
import Button from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import { MenuItem, MenuPanel } from '@/shared/components/Menu';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useTranslation } from '@/shared/i18n';
import {
  buildIcsContent,
  calendarFileName,
  googleCalendarUrl,
  outlookCalendarUrl,
  type CalendarEvent,
} from '@/shared/utils/icsCalendar';
import { downloadBlob } from '@/shared/utils/downloadBlob';
import { apiPath, apiUrl } from '@/shared/api/client';
import styles from './EventCalendarMenu.module.css';

type EventCalendarMenuProps = {
  title: string;
  date: string;
  time: string;
  url?: string;
  slug?: string;
  triggerLabel?: string;
  triggerClassName?: string;
  triggerVariant?: 'secondary' | 'ghost';
  triggerTrailing?: ReactNode;
  className?: string;
  inline?: boolean;
};

export default function EventCalendarMenu({
  title,
  date,
  time,
  url,
  slug,
  triggerLabel,
  triggerClassName,
  triggerVariant = 'secondary',
  triggerTrailing,
  className,
  inline = false,
}: Readonly<EventCalendarMenuProps>) {
  const { t } = useTranslation();
  const menu = useMenuState({ placement: 'auto' });

  const calendarEvent: CalendarEvent = {
    title,
    date,
    time,
    url,
    description: url
      ? t('events.calendar.icsDescription', { url })
      : t('events.calendar.icsDescriptionNoUrl'),
  };

  const googleHref = googleCalendarUrl(calendarEvent);
  const outlookHref = outlookCalendarUrl(calendarEvent);
  if (!googleHref || !outlookHref) return null;

  const handleDownloadIcs = () => {
    const content = buildIcsContent(calendarEvent);
    if (!content) return;
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    if (!downloadBlob(blob, calendarFileName(calendarEvent))) return;
    menu.close();
  };

  const externalIcon = <ExternalLink size={ICON_SIZE.md} aria-hidden />;
  const downloadIcon = <Download size={ICON_SIZE.md} aria-hidden />;
  const panelProps = inline
    ? { ...menu.panelProps, style: undefined, 'data-placement': undefined }
    : menu.panelProps;

  return (
    <div
      className={clsx(styles.container, inline && styles.inline, className)}
      ref={menu.containerRef}
    >
      {triggerLabel ? (
        <Button
          {...menu.triggerProps}
          variant={menu.open && !inline ? 'soft' : triggerVariant}
          className={triggerClassName}
        >
          <CalendarPlus size={ICON_SIZE.md} aria-hidden />
          {triggerLabel}
          {triggerTrailing}
        </Button>
      ) : (
        <IconButton {...menu.triggerProps} size="lg" ariaLabel={t('events.calendar.addButton')}>
          <CalendarPlus size={ICON_SIZE.md} aria-hidden />
        </IconButton>
      )}

      {menu.open ? (
        <MenuPanel
          {...panelProps}
          anchored={!inline}
          embedded={inline}
          className={inline ? styles.inlinePanel : undefined}
          ariaLabel={t('events.calendar.menuLabel')}
        >
          <MenuItem href={googleHref} external icon={externalIcon} onClick={menu.close}>
            {t('events.calendar.google')}
          </MenuItem>
          <MenuItem href={outlookHref} external icon={externalIcon} onClick={menu.close}>
            {t('events.calendar.outlook')}
          </MenuItem>
          {slug ? (
            <MenuItem
              href={apiUrl(apiPath('events', slug, 'calendar.ics'))}
              icon={downloadIcon}
              onClick={menu.close}
            >
              {t('events.calendar.apple')}
            </MenuItem>
          ) : (
            <MenuItem icon={downloadIcon} onClick={handleDownloadIcs}>
              {t('events.calendar.apple')}
            </MenuItem>
          )}
        </MenuPanel>
      ) : null}
    </div>
  );
}
