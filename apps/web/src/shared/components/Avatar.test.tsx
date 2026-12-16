import { describe, it, expect } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import Avatar from '@/shared/components/Avatar';
import type { AvatarFrameId } from '@/shared/components/AvatarFrameRing';
import styles from '@/shared/components/Avatar.module.css';
import { avatarUrl } from '@/shared/utils/avatar';

describe('Avatar', () => {
  it('renders the avatar image, decorative and sized by the size prop', () => {
    const { container } = render(<Avatar avatarId="cat-3" size="lg" />);

    const img = container.querySelector('img');
    expect(img).toHaveAttribute('src', avatarUrl('cat-3'));
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('aria-hidden', 'true');
    expect(img).toHaveAttribute('width', '56');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).not.toHaveAttribute('fetchpriority');
  });

  it('loads a priority avatar at once and ahead of the other images', () => {
    const { container } = render(<Avatar avatarId="cat-3" size="xl" priority />);

    const img = container.querySelector('img');
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('fetchpriority', 'high');
  });

  it('shows a profile photo served by the API', () => {
    const { container } = render(<Avatar avatarId="photo:0123456789abcdef0123456789abcdef" />);

    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      avatarUrl('photo:0123456789abcdef0123456789abcdef')
    );
  });

  it('falls back to the initials when the image no longer answers', () => {
    const { container } = render(
      <Avatar avatarId="photo:0123456789abcdef0123456789abcdef" pseudo="léa martin" />
    );

    fireEvent.error(container.querySelector('img')!);

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('LM');
  });

  it('shows the new image again once the avatar changes after a failure', () => {
    const { container, rerender } = render(
      <Avatar avatarId="photo:0123456789abcdef0123456789abcdef" pseudo="léa" />
    );
    fireEvent.error(container.querySelector('img')!);

    rerender(<Avatar avatarId="bolt" pseudo="léa" />);

    expect(container.querySelector('img')).toHaveAttribute('src', avatarUrl('bolt'));
  });

  it('sans avatar, affiche les initiales du pseudo en majuscules', () => {
    const { container } = render(<Avatar avatarId={null} pseudo="léa martin" />);

    expect(container.textContent).toBe('LM');
    expect(container.firstElementChild).toHaveClass(styles.initials!);
    expect(container.querySelector('img')).toBeNull();
  });

  it('draws the initials as a picture that scales with its box, like a photo', () => {
    const { container } = render(<Avatar avatarId={null} pseudo="léa martin" size="xs" />);

    const picture = container.firstElementChild;
    expect(picture?.tagName.toLowerCase()).toBe('svg');
    expect(picture).toHaveAttribute('viewBox', '0 0 100 100');
    expect(picture).toHaveAttribute('aria-hidden', 'true');
    expect(picture).toHaveClass(styles.xs!);
    expect(picture?.querySelector('text')).toHaveTextContent('LM');
  });

  it('keeps the same letter size relative to the circle whatever the avatar size', () => {
    const letterSizeAt = (size: 'xs' | 'xl') =>
      render(<Avatar avatarId={null} pseudo="léa martin" size={size} />)
        .container.querySelector('text')
        ?.getAttribute('font-size');

    expect(letterSizeAt('xs')).toBeTruthy();
    expect(letterSizeAt('xs')).toBe(letterSizeAt('xl'));
  });

  it('a single-word pseudo gives its first two letters', () => {
    const { container } = render(<Avatar avatarId={undefined} pseudo="zoé" />);

    expect(container.textContent).toBe('ZO');
  });

  it('sans avatar ni pseudo, rend une pastille vide', () => {
    const { container } = render(<Avatar avatarId={null} size="xs" />);

    const placeholder = container.firstElementChild;
    expect(placeholder).toHaveClass(styles.placeholder!);
    expect(placeholder).toHaveClass(styles.xs!);
    expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    expect(placeholder).not.toHaveAttribute('style');
  });

  it('the colour of the initials is a palette token that only depends on the pseudo', () => {
    const first = render(<Avatar avatarId={null} pseudo="Alice" />).container.firstElementChild;
    const again = render(<Avatar avatarId={null} pseudo="Alice" />).container.firstElementChild;
    const other = render(<Avatar avatarId={null} pseudo="Bob" />).container.firstElementChild;

    expect(first).toHaveAttribute('data-palette');
    expect(first?.getAttribute('data-palette')).toBe(again?.getAttribute('data-palette'));
    expect(first?.getAttribute('data-palette')).not.toBe(other?.getAttribute('data-palette'));
    expect(first).not.toHaveAttribute('style');
  });

  it('draws a halo around the avatar of whoever is proposing a film', () => {
    const { container } = render(<Avatar avatarId={null} pseudo="Carla" halo />);

    expect(container.firstElementChild).toHaveClass(styles.halo!);
  });

  it('draws the chosen frame around a medium or larger avatar, still once', () => {
    const { container } = render(<Avatar avatarId="cat-3" size="md" frame="flame" />);

    const frame = container.querySelector('[data-frame]');
    expect(frame).toHaveAttribute('data-frame', 'flame');
    expect(frame).toHaveAttribute('aria-hidden', 'true');
    expect(frame).not.toHaveAttribute('data-animated');
    expect(container.querySelector('img')).toHaveAttribute('width', '36');
  });

  it.each(['xs', 'sm'] as const)('draws the frame around a %s avatar too', (size) => {
    const { container } = render(<Avatar avatarId="cat-3" size={size} frame="patron" />);

    expect(container.querySelector('[data-frame]')).toHaveAttribute('data-frame', 'patron');
  });

  it('plays the frame animation only when asked', () => {
    const { container } = render(
      <Avatar pseudo="Léa" avatarId={null} size="xl" frame="filmGold" animateFrame />
    );

    const frame = container.querySelector('[data-frame]');
    expect(frame).toHaveAttribute('data-animated', 'true');
    expect(frame).toHaveTextContent('30');
  });

  it.each([null, 'neon'])('draws no frame for %s', (frame) => {
    const { container } = render(
      <Avatar avatarId="cat-3" size="xl" frame={frame as AvatarFrameId | null} />
    );

    expect(container.querySelector('[data-frame]')).toBeNull();
    expect(container.firstElementChild?.tagName).toBe('IMG');
  });
});
