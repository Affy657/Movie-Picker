import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AvatarStack from './AvatarStack';
import styles from './AvatarStack.module.css';

const PEOPLE = [
  { key: '1', avatarId: null, pseudo: 'Alice' },
  { key: '2', avatarId: null, pseudo: 'Bob' },
  { key: '3', avatarId: null, pseudo: 'Chloé' },
  { key: '4', avatarId: null, pseudo: 'Dan' },
  { key: '5', avatarId: null, pseudo: 'Eve' },
];

describe('AvatarStack', () => {
  it('shows at most max avatars and a +N pill for the rest', () => {
    render(<AvatarStack people={PEOPLE} max={3} />);
    expect(screen.getAllByText(/^[A-Z]{2}$/)).toHaveLength(3);
    expect(screen.getByText('+2').parentElement).toHaveClass(styles.more!);
  });

  it('gives a framed avatar room for its frame and a separating edge, and only that one', () => {
    const { container } = render(
      <AvatarStack
        people={[
          { key: '1', avatarId: null, pseudo: 'Alice', frame: 'flame' },
          { key: '2', avatarId: null, pseudo: 'Bob' },
          { key: '3', avatarId: null, pseudo: 'Chloé', frame: 'unknownFrame' as never },
        ]}
      />
    );

    const items = container.querySelectorAll(`.${styles.item}`);
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveClass(styles.framed!);
    expect(items[1]).not.toHaveClass(styles.framed!);
    expect(items[2]).not.toHaveClass(styles.framed!);
  });

  it('is decorative by default and announces its label when labelled', () => {
    const { container, rerender } = render(<AvatarStack people={PEOPLE.slice(0, 2)} />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByText(/^\+/)).toBeNull();

    rerender(<AvatarStack people={PEOPLE.slice(0, 2)} ariaLabel="Alice et Bob" />);
    expect(container.firstElementChild).not.toHaveAttribute('aria-hidden');
    expect(screen.getByText('Alice et Bob')).toHaveClass('visually-hidden');
    expect(screen.getByText('Alice et Bob').nextElementSibling).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });

  it('takes an explicit hidden count when the list is only a sample', () => {
    render(<AvatarStack people={PEOPLE.slice(0, 2)} hidden={7} />);
    expect(screen.getByText('+7')).toBeInTheDocument();
  });

  it('draws the frame each person wears', () => {
    const { container } = render(
      <AvatarStack
        people={[
          { key: '1', avatarId: 'cat-3', pseudo: 'Alice', frame: 'flame' },
          { key: '2', avatarId: 'cat-4', pseudo: 'Bob' },
        ]}
      />
    );
    expect(
      Array.from(container.querySelectorAll('[data-frame]'), (ring) =>
        ring.getAttribute('data-frame')
      )
    ).toEqual(['flame']);
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(<AvatarStack people={[]} />);
    expect(container.firstElementChild).toBeNull();
  });
});
