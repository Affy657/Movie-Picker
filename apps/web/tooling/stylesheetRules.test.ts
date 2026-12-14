import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(import.meta.dirname, '../src');

function escapeForPattern(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function declarationsOf(stylesheetFromSrc: string, selector: string): string {
  const css = readFileSync(path.join(SRC_ROOT, stylesheetFromSrc), 'utf8');
  const rule = new RegExp(
    String.raw`(?:^|[},\s])${escapeForPattern(selector)}\s*(?:,[^{]*)?\{([^}]*)\}`,
    'g'
  );
  return [...css.matchAll(rule)].map((match) => match[1]).join(';');
}

describe('stylesheet rules that a rendered test cannot see', () => {
  it('a button sets its own line height, so a link styled as a button is as tall as a button', () => {
    expect(declarationsOf('shared/components/Button.module.css', '.btn')).toMatch(
      /line-height:\s*var\(--leading-tight\)/
    );
  });

  it('on a phone, the snapping rails of a film page keep their side margin once scrolled', () => {
    const rails = declarationsOf('app/pages/movie/MovieSections.module.css', '.videos');
    expect(rails).toMatch(/scroll-snap-type:\s*x mandatory/);
    expect(rails).toMatch(/scroll-padding-inline:\s*var\(--space-4\)/);
  });

  it('the theme of a night has room for capital accents (COMÉDIE)', () => {
    const theme = declarationsOf(
      'features/events/pages/event-detail/EventDetailHeader.module.css',
      '.theme'
    );
    expect(theme).not.toMatch(/line-height:\s*var\(--leading-none\)/);
    expect(theme).toMatch(/line-height:\s*var\(--leading-snug\)/);
  });
});
