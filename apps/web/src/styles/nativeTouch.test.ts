import { describe, expect, it } from 'vitest';
import foundation from './01-foundation.css?raw';

function declarationsFor(selector: string): string {
  const rules = foundation.split('}').map((rule) => rule.split('{'));
  return rules
    .filter(([selectors]) =>
      (selectors ?? '')
        .split(',')
        .map((part) => part.trim())
        .includes(selector)
    )
    .map(([, declarations]) => declarations ?? '')
    .join('\n');
}

describe('long press on the controls of the app', () => {
  it.each(['button', "[role='button']", "[role='tab']", "[role='menuitem']", 'nav a'])(
    'neither selects the label nor opens the link sheet on %s',
    (selector) => {
      const rule = declarationsFor(selector);
      expect(rule).toContain('-webkit-user-select: none');
      expect(rule).toContain('user-select: none');
      expect(rule).toContain('-webkit-touch-callout: none');
    }
  );
});
