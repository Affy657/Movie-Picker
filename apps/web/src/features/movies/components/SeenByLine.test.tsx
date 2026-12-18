import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider, t } from '@/shared/i18n';
import SeenByLine, { seenByNames } from './SeenByLine';

const people = (names: string[]) => names.map((name) => ({ key: name, name, avatarId: null }));

describe('seenByNames', () => {
  it('names up to three people, then counts the others', () => {
    expect(seenByNames(['Léa'], t)).toBe('Léa');
    expect(seenByNames(['Léa', 'Tom'], t)).toBe('Léa et Tom');
    expect(seenByNames(['Léa', 'Tom', 'Inès'], t)).toBe('Léa, Tom et Inès');
    expect(seenByNames(['Léa', 'Tom', 'Inès', 'Zoé', 'Sam'], t)).toBe('Léa, Tom et 3 autres');
  });
});

describe('SeenByLine', () => {
  it('says who saw the title next to their faces', () => {
    render(
      <LocaleProvider>
        <SeenByLine people={people(['Léa', 'Tom'])} />
      </LocaleProvider>
    );

    expect(screen.getByText('Vu par Léa et Tom')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says nobody when nobody saw it', () => {
    const { container } = render(
      <LocaleProvider>
        <SeenByLine people={[]} />
      </LocaleProvider>
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('names the friends and opens their list when it can', async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <SeenByLine people={people(['Léa', 'Tom', 'Inès'])} friends onOpen={onOpen} />
      </LocaleProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Vu par Léa, Tom et Inès, de vos amis' }));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
