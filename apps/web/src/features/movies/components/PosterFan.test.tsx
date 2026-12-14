import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import PosterFan from './PosterFan';

function renderedSources(container: HTMLElement): string[] {
  return [...container.querySelectorAll('img')].map((img) => img.getAttribute('src') ?? '');
}

describe('PosterFan', () => {
  it('loads relayed posters at list size whatever size the API served', () => {
    const { container } = render(
      <PosterFan
        layout="spread"
        srcs={[
          'https://api.example.test/api/v1/posters/tmdb/w500/first.jpg',
          'https://api.example.test/api/v1/posters/tmdb/w780/second.jpg',
        ]}
      />
    );

    expect(renderedSources(container)).toEqual([
      'https://api.example.test/api/v1/posters/tmdb/w185/first.jpg',
      'https://api.example.test/api/v1/posters/tmdb/w185/second.jpg',
    ]);
  });

  it('loads TMDB posters at list size', () => {
    const { container } = render(
      <PosterFan srcs={['https://image.tmdb.org/t/p/original/poster.jpg']} />
    );

    expect(renderedSources(container)).toEqual(['https://image.tmdb.org/t/p/w185/poster.jpg']);
  });

  it('keeps a poster it cannot resize as it is', () => {
    const { container } = render(<PosterFan srcs={['/avatars/custom.png']} />);

    expect(renderedSources(container)).toEqual(['/avatars/custom.png']);
  });
});
