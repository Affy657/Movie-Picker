import type { ReactNode } from 'react';
import styles from './Keycap.module.css';

export default function Keycap({ children }: Readonly<{ children: ReactNode }>) {
  return <kbd className={styles.keycap}>{children}</kbd>;
}
