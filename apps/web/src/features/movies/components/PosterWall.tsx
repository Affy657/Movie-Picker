import { useMemo } from 'react';
import clsx from 'clsx';
import { useMovieShowcase } from '@/features/movies/hooks/useMovieShowcase';
import { useAfterIdle } from '@/shared/hooks/useAfterIdle';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import { posterWallTiles } from './posterWallTiles';
import styles from './PosterWall.module.css';

const WALL_TILES = 448;
const WALL_TILES_MOBILE = 42;
const WALL_POSTER_SIZE = 'w154';
const WALL_POSTER_SIZE_MOBILE = 'w92';

type PosterWallVeil = 'side' | 'even' | 'spot';

const VEIL_CLASS: Record<PosterWallVeil, string | undefined> = {
  side: undefined,
  even: styles.even,
  spot: styles.spot,
};

export default function PosterWall({ veil = 'side' }: Readonly<{ veil?: PosterWallVeil }>) {
  const ready = useAfterIdle();
  const isMobile = useIsMobile();
  const trending = useMovieShowcase({ section: 'trending' });
  const count = isMobile ? WALL_TILES_MOBILE : WALL_TILES;
  const posterSize = isMobile ? WALL_POSTER_SIZE_MOBILE : WALL_POSTER_SIZE;
  const items = trending.data?.items;
  const tiles = useMemo(() => {
    const posters = (items ?? [])
      .map((item) => posterSrcAtSize(posterImageSrc(item.posterPath), posterSize))
      .filter((src): src is string => src != null);
    return posterWallTiles([...new Set(posters)].slice(0, count), count);
  }, [items, count, posterSize]);

  return (
    <div className={clsx(styles.wall, VEIL_CLASS[veil])} aria-hidden="true">
      {ready && tiles.length > 0 ? (
        <div className={styles.track}>
          {tiles.map((tile) => (
            <img key={tile.key} src={tile.poster} alt="" className={styles.tile} decoding="async" />
          ))}
        </div>
      ) : null}
    </div>
  );
}
