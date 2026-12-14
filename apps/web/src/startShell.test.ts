import { afterEach, describe, expect, it, vi } from 'vitest';

import { en } from '@/shared/i18n/locales/en';
import { fr } from '@/shared/i18n/locales/fr';
import { BOOT_FAILURE_COPY } from '@/shared/pwa/bootFailure';

import indexHtml from '../index.html?raw';

function entryFailureScript(): string {
  const parsed = new DOMParser().parseFromString(indexHtml, 'text/html');
  const scripts = [...parsed.querySelectorAll('script')]
    .filter((element) => element.attributes.length === 0)
    .map((element) => element.textContent ?? '');
  const script = scripts.find((code) => code.includes("addEventListener('error'"));
  expect(script).toBeDefined();
  return script!;
}

function startShell(lang: 'fr' | 'en'): { splash: HTMLElement; root: HTMLElement } {
  document.documentElement.lang = lang;
  document.body.innerHTML = '<div id="splash"></div><div id="root"></div>';
  new Function(entryFailureScript())();
  return {
    splash: document.getElementById('splash')!,
    root: document.getElementById('root')!,
  };
}

function failToLoad(element: HTMLElement): void {
  document.body.append(element);
  element.dispatchEvent(new Event('error'));
}

function moduleScript(): HTMLScriptElement {
  const script = document.createElement('script');
  script.type = 'module';
  return script;
}

describe('entry graph failure fallback', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.lang = 'fr';
  });

  it.each(['fr', 'en'] as const)(
    'replaces the splash with the reload panel when the entry module fails, in %s',
    (lang) => {
      const { root } = startShell(lang);

      failToLoad(moduleScript());

      expect(document.getElementById('splash')).toBeNull();
      const panel = root.querySelector('.boot-failure');
      expect(panel).toHaveAttribute('role', 'alert');
      expect(panel?.querySelector('p')).toHaveTextContent(BOOT_FAILURE_COPY[lang].message);
      expect(panel?.querySelector('button')).toHaveTextContent(
        BOOT_FAILURE_COPY[lang].reloadButton
      );
    }
  );

  it('keeps the splash when another resource fails', () => {
    const { root } = startShell('fr');

    failToLoad(document.createElement('img'));
    failToLoad(document.createElement('script'));

    expect(document.getElementById('splash')).not.toBeNull();
    expect(root).toBeEmptyDOMElement();
  });

  it('leaves a mounted application alone', () => {
    const { root } = startShell('fr');
    root.innerHTML = '<main>app</main>';

    failToLoad(moduleScript());

    expect(root.querySelector('.boot-failure')).toBeNull();
    expect(document.getElementById('splash')).not.toBeNull();
  });
});

function homeShellScript(): string {
  const parsed = new DOMParser().parseFromString(indexHtml, 'text/html');
  const script = [...parsed.querySelectorAll('script')]
    .map((element) => element.textContent ?? '')
    .find((code) => code.includes("getElementById('splash-title')"));
  expect(script).toBeDefined();
  return script!;
}

function paintHomeShell(lang: 'fr' | 'en', { signedIn = true } = {}): HTMLElement {
  if (signedIn) localStorage.setItem('mp.session-hint', '1');
  else localStorage.removeItem('mp.session-hint');
  document.documentElement.lang = lang;
  document.documentElement.dataset.startRoute = 'home';
  document.body.innerHTML =
    '<div id="splash"><span id="splash-brand"></span><p id="splash-title"></p></div>';
  new Function(homeShellScript())();
  return document.getElementById('splash-title')!;
}

describe('coquille de demarrage', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.lang = 'fr';
    delete document.documentElement.dataset.startRoute;
  });

  it.each([
    ['fr', fr],
    ['en', en],
  ] as const)(
    'paints the home title and intro in one text block, so a phone first poster stays smaller, in %s',
    (lang, locale) => {
      const title = paintHomeShell(lang);

      expect(title.firstChild?.textContent).toBe(locale.home.title);
      expect(title.querySelector('br')).not.toBeNull();
      expect(title.querySelector('.splash-intro')).toHaveTextContent(locale.home.intro);
      expect(title.querySelector('.splash-intro')?.tagName).toBe('SPAN');
    }
  );

  it.each([
    ['fr', fr],
    ['en', en],
  ] as const)(
    'paints the visitor title and lead in one text block when no session is remembered, in %s',
    (lang, locale) => {
      const title = paintHomeShell(lang, { signedIn: false });

      expect(title.firstChild?.textContent).toBe(
        `${locale.home.visitor.titleLead} ${locale.home.visitor.titleAccent}`
      );
      expect(title.querySelector('br')).not.toBeNull();
      expect(title.querySelector('.splash-intro')).toHaveTextContent(locale.home.visitor.lead);
      expect(title.querySelector('.splash-intro')?.tagName).toBe('SPAN');
    }
  );

  it('reprend mot pour mot le titre de la page d accueil dans les deux langues', () => {
    expect(indexHtml).toContain(fr.home.title);
    expect(indexHtml).toContain(en.home.title);
  });

  it('keeps the title lines of the shell unbalanced, so a phone first poster stays smaller', () => {
    const rule = /#splash-title\s*\{([^}]*)\}/.exec(indexHtml)?.[1] ?? '';
    expect(rule).toContain('font-size: 32px');
    expect(rule).not.toMatch(/text-wrap:\s*balance/);
  });

  it('ne pose la coquille que sur la route racine', () => {
    expect(indexHtml).toContain("location.pathname === '/'");
  });

  it('reprend la cle de stockage et la langue par defaut de preferredLocale', () => {
    expect(indexHtml).toContain("localStorage.getItem('moviepicker-locale')");
    expect(indexHtml).toContain("stored === 'en' ? 'en' : 'fr'");
    expect(indexHtml).not.toContain('navigator.language');
  });

  it('titre la coquille comme la page d accueil, en francais', () => {
    expect(indexHtml).toContain(`<title>${fr.home.seoTitle}</title>`);
    expect(indexHtml).toContain(`<meta property="og:title" content="${fr.home.seoTitle}" />`);
  });
});

function startRouteScript(): string {
  const parsed = new DOMParser().parseFromString(indexHtml, 'text/html');
  const script = [...parsed.querySelectorAll('script')]
    .map((element) => element.textContent ?? '')
    .find((code) => code.includes('dataset.startRoute ='));
  expect(script).toBeDefined();
  return script!;
}

describe('start route of the shell', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.startRoute;
  });

  function runAt(standalone: boolean): string | undefined {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({ matches: standalone && query === '(display-mode: standalone)' }))
    );
    new Function(startRouteScript())();
    return document.documentElement.dataset.startRoute;
  }

  it('paints the home title on the root route in a browser tab', () => {
    expect(globalThis.location.pathname).toBe('/');
    expect(runAt(false)).toBe('home');
  });

  it('keeps the logo on the root route of the installed app, so it follows the launch screen of iOS', () => {
    expect(runAt(true)).toBeUndefined();
  });
});
