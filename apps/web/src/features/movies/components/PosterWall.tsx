import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import clsx from 'clsx';
import { useMovieShowcase } from '@/features/movies/hooks/useMovieShowcase';
import { useAfterIdle } from '@/shared/hooks/useAfterIdle';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { posterImageSrc, posterSrcAtSize } from '@/shared/utils/posterUrl';
import {
  SINGLE_POSTER_GRID,
  posterWallGrid,
  posterWallTiles,
  type PosterWallGrid,
} from './posterWallTiles';
import styles from './PosterWall.module.css';

const WALL_POSTER_SIZE = 'w154';
const WALL_POSTER_SIZE_MOBILE = 'w92';

type PosterWallVeil = 'side' | 'even' | 'spot';

const VEIL_CLASS: Record<PosterWallVeil, string | undefined> = {
  side: undefined,
  even: styles.even,
  spot: styles.spot,
};

function measuredGrid(wall: HTMLElement, track: HTMLElement): PosterWallGrid {
  const tile = track.firstElementChild;
  if (!(tile instanceof HTMLElement)) return SINGLE_POSTER_GRID;
  const trackStyle = getComputedStyle(track);
  return posterWallGrid({
    width: wall.clientWidth,
    height: wall.clientHeight,
    tileWidth: tile.offsetWidth,
    tileHeight: tile.offsetHeight,
    columnGap: Number.parseFloat(trackStyle.columnGap) || 0,
    rowGap: Number.parseFloat(trackStyle.rowGap) || 0,
    tiltDegrees: Number.parseFloat(trackStyle.rotate) || 0,
  });
}

function useWallGrid(
  wallRef: RefObject<HTMLDivElement | null>,
  trackRef: RefObject<HTMLDivElement | null>,
  hasTrack: boolean
): PosterWallGrid {
  const [grid, setGrid] = useState<PosterWallGrid>(SINGLE_POSTER_GRID);
  useLayoutEffect(() => {
    const wall = wallRef.current;
    const track = trackRef.current;
    if (!hasTrack || !wall || !track) return undefined;
    const fitWall = () => {
      const next = measuredGrid(wall, track);
      setGrid((current) =>
        current.columns === next.columns && current.rows === next.rows ? current : next
      );
    };
    fitWall();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(fitWall);
    observer.observe(wall);
    return () => observer.disconnect();
  }, [wallRef, trackRef, hasTrack]);
  return grid;
}

export default function PosterWall({ veil = 'side' }: Readonly<{ veil?: PosterWallVeil }>) {
  const ready = useAfterIdle();
  const isMobile = useIsMobile();
  const trending = useMovieShowcase({ section: 'trending' });
  const posterSize = isMobile ? WALL_POSTER_SIZE_MOBILE : WALL_POSTER_SIZE;
  const items = trending.data?.items;
  const posters = useMemo(
    () => [
      ...new Set(
        (items ?? [])
          .map((item) => posterSrcAtSize(posterImageSrc(item.posterPath), posterSize))
          .filter((src): src is string => src != null)
      ),
    ],
    [items, posterSize]
  );
  const hasTrack = ready && posters.length > 0;
  const wallRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const grid = useWallGrid(wallRef, trackRef, hasTrack);
  const count = grid.columns * grid.rows;
  const tiles = useMemo(() => posterWallTiles(posters.slice(0, count), count), [posters, count]);

  return (
    <div
      ref={wallRef}
      className={clsx(styles.wall, VEIL_CLASS[veil])}
      aria-hidden="true"
      data-testid="poster-wall"
    >
      {hasTrack ? (
        <div
          ref={trackRef}
          className={styles.track}
          style={{ '--wall-columns': grid.columns } as CSSProperties}
        >
          {tiles.map((tile) => (
            <img key={tile.key} src={tile.poster} alt="" className={styles.tile} decoding="async" />
          ))}
        </div>
      ) : null}
    </div>
  );
}
