import { useMemo, useState, type ReactNode } from 'react';
import { CircleAlert, Download, RotateCcw, Share2 } from 'lucide-react';
import Button from '@/shared/components/Button';
import EmptyState from '@/shared/components/EmptyState';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import type { ShareSurface } from '@/shared/hooks/useShareAction';
import { useTranslation } from '@/shared/i18n';
import { copyTextToClipboard } from '@/shared/utils/copyTextToClipboard';
import { downloadBlob } from '@/shared/utils/downloadBlob';
import { canShareImageFile, shareImageFile } from '@/shared/utils/shareImageFile';
import type { StoryImageState } from './useStoryImage';
import styles from './Story.module.css';

type StoryFileShareInput = {
  image: StoryImageState;
  fileName: string;
  url: string;
  surface: ShareSurface;
};

export type StoryFileShare = {
  canShareFile: boolean;
  linkCopied: boolean;
  download: () => void;
  share: () => Promise<void>;
};

export function useStoryFileShare({
  image,
  fileName,
  url,
  surface,
}: StoryFileShareInput): StoryFileShare {
  const { track } = useAnalytics();
  const [linkCopied, setLinkCopied] = useState(false);
  const canShareFile = useMemo(
    () => image.blob !== null && canShareImageFile(image.blob, fileName),
    [image.blob, fileName]
  );

  const download = () => {
    if (!image.blob) return;
    downloadBlob(image.blob, fileName);
    track('link_shared', { method: 'story_download', surface });
  };

  const share = async () => {
    if (!image.blob) return;
    const copied = copyTextToClipboard(url);
    const outcome = await shareImageFile({ blob: image.blob, fileName });
    if (outcome === 'cancelled') return;
    track('link_shared', { method: 'story', surface });
    setLinkCopied(await copied);
  };

  return { canShareFile, linkCopied, download, share };
}

export function StoryPreview({
  image,
  alt,
}: Readonly<{ image: StoryImageState; alt: string }>): ReactNode {
  const { t } = useTranslation();
  if (image.status === 'ready' && image.url) {
    return <img className={styles.preview} src={image.url} alt={alt} draggable={false} />;
  }
  return <output className={styles.placeholder}>{t('events.recap.story.preparing')}</output>;
}

export function StoryImageError({
  image,
  message,
}: Readonly<{ image: StoryImageState; message: string }>) {
  const { t } = useTranslation();
  return (
    <EmptyState
      className={styles.error}
      compact
      icon={<CircleAlert size={ICON_SIZE.lg} aria-hidden />}
      title={t('events.recap.story.errorTitle')}
      message={message}
      actions={
        <Button type="button" variant="primary" onClick={image.retry}>
          <RotateCcw size={ICON_SIZE.md} aria-hidden />
          {t('common.retry')}
        </Button>
      }
    />
  );
}

type StoryActionsProps = Readonly<{ image: StoryImageState; fileShare: StoryFileShare }>;

export function StoryShareButton({ image, fileShare }: StoryActionsProps) {
  const { t } = useTranslation();
  if (image.status === 'error' || !fileShare.canShareFile) return null;
  return (
    <Button type="button" variant="primary" onClick={() => void fileShare.share()}>
      <Share2 size={ICON_SIZE.md} aria-hidden />
      {t('events.recap.story.share')}
    </Button>
  );
}

export function StoryShareActions({ image, fileShare }: StoryActionsProps) {
  const { t } = useTranslation();
  if (image.status === 'error') return null;
  return (
    <>
      <Button
        type="button"
        variant={fileShare.canShareFile ? 'secondary' : 'primary'}
        disabled={image.status !== 'ready'}
        onClick={fileShare.download}
      >
        <Download size={ICON_SIZE.md} aria-hidden />
        {t('events.recap.story.download')}
      </Button>
      <StoryShareButton image={image} fileShare={fileShare} />
    </>
  );
}
