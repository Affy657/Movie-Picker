import { startCardApp } from './cardApp';

const root = document.getElementById('card');
const logo =
  document.querySelector<HTMLMetaElement>('meta[name="movie-picker-logo"]')?.content ?? '';
if (root) startCardApp(window, root, logo);
