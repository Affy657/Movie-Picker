import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const shellCss = readFileSync(
  resolve(__dirname, '../src/app/components/AppShell.module.css'),
  'utf8'
);

type CssRule = { selectors: string[]; declarations: string };

const rules: CssRule[] = shellCss
  .split('}')
  .map((rule) => rule.split('{'))
  .filter(([, declarations]) => declarations !== undefined)
  .map(([selectors, declarations]) => ({
    selectors: (selectors ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean),
    declarations: declarations ?? '',
  }));

function declarationsFor(selector: string): string {
  return rules
    .filter((rule) => rule.selectors.includes(selector))
    .map((rule) => rule.declarations)
    .join('\n');
}

describe('fixed layers of the app shell on iPhone', () => {
  it('hides the header without adding a fixed layer over the status bar', () => {
    const hiddenShellPseudoElements = rules.filter((rule) =>
      rule.selectors.some((selector) => /data-header-hidden\]::?(before|after)/.test(selector))
    );
    expect(hiddenShellPseudoElements).toEqual([]);
  });

  it('keeps the safe area strip of the hidden header on screen', () => {
    expect(declarationsFor('.root[data-header-hidden] .header')).toMatch(
      /transform:\s*translateY\(calc\(-100% \+ env\(safe-area-inset-top, 0px\)\)\)/
    );
  });

  it('pins the skip link to the screen only while it has the focus', () => {
    expect(declarationsFor('.skipLink')).not.toContain('position: fixed');
    expect(declarationsFor('.skipLink:focus')).toContain('position: fixed');
  });
});
