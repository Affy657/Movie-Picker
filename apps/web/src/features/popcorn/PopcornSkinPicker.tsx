import { useEffect, useId, useRef } from 'react';
import { ChoiceCard, ChoiceGroup } from '@/shared/components/ChoiceCard';
import { useTranslation } from '@/shared/i18n';
import { drawPopcornBucket } from './drawPopcornActors';
import { readPopcornPalette, readPopcornSkinPalette } from './popcornPalette';
import { POPCORN_PLAYER } from './popcornRun';
import { POPCORN_SKINS, popcornSkinUnlocked, type PopcornSkinId } from './popcornSkins';
import styles from './PopcornGame.module.css';

const PREVIEW_SIZE = 48;
const PREVIEW_GROUND = 44;
const PREVIEW_DENSITY = 2;

const LOCKED_LABEL = {
  feature: 'popcorn.skins.lockedFeature',
  finale: 'popcorn.skins.lockedFinale',
  credits: 'popcorn.skins.lockedCredits',
} as const;

function SkinPreview({ skin }: Readonly<{ skin: PopcornSkinId }>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.width = PREVIEW_SIZE * PREVIEW_DENSITY;
    canvas.height = PREVIEW_SIZE * PREVIEW_DENSITY;
    ctx.setTransform(PREVIEW_DENSITY, 0, 0, PREVIEW_DENSITY, 0, 0);
    ctx.clearRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    ctx.translate(PREVIEW_SIZE / 2 - (POPCORN_PLAYER.x + POPCORN_PLAYER.width / 2), 0);
    drawPopcornBucket(
      ctx,
      readPopcornPalette(canvas),
      readPopcornSkinPalette(skin, canvas),
      { phase: 'play', groundY: PREVIEW_GROUND, y: 0, vy: 0, squash: 0, deathTime: 0 },
      1
    );
  }, [skin]);
  return <canvas ref={canvasRef} className={styles.skinPreview} aria-hidden="true" />;
}

type PopcornSkinPickerProps = {
  value: PopcornSkinId;
  best: number;
  onChange: (skin: PopcornSkinId) => void;
};

export default function PopcornSkinPicker({
  value,
  best,
  onChange,
}: Readonly<PopcornSkinPickerProps>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section className={styles.skins} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.boardTitle}>
        {t('popcorn.skins.label')}
      </h3>
      <ChoiceGroup
        value={value}
        onChange={onChange}
        ariaLabelledBy={titleId}
        className={styles.skinGrid}
      >
        {POPCORN_SKINS.map((skin) => {
          const unlocked = popcornSkinUnlocked(skin.id, best);
          return (
            <ChoiceCard
              key={skin.id}
              value={skin.id}
              layout="tile"
              className={styles.skinCard}
              disabled={!unlocked}
              title={t(`popcorn.skins.${skin.id}`)}
              description={
                !unlocked && skin.stage
                  ? t(LOCKED_LABEL[skin.stage as keyof typeof LOCKED_LABEL])
                  : undefined
              }
            >
              <SkinPreview skin={skin.id} />
            </ChoiceCard>
          );
        })}
      </ChoiceGroup>
    </section>
  );
}
