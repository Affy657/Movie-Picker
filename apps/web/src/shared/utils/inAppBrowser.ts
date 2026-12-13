const KNOWN_IN_APP_BROWSER_PATTERNS = [
  /Snapchat/i,
  /Instagram/i,
  /BytedanceWebview|TikTok|musical_ly/i,
  /FBAN|FBAV|FB_IAB|FB4A|FBIOS/i,
  /WhatsApp/i,
];

function isIosInAppWebView(userAgent: string): boolean {
  if (!/iPhone|iPad|iPod/i.test(userAgent)) return false;
  if (!/AppleWebKit/i.test(userAgent)) return false;
  return !/Safari/i.test(userAgent);
}

export function isKnownInAppBrowser(userAgent: string): boolean {
  if (KNOWN_IN_APP_BROWSER_PATTERNS.some((pattern) => pattern.test(userAgent))) return true;
  return isIosInAppWebView(userAgent);
}

export function buildSystemBrowserOpenUrl(href: string, userAgent: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return `x-safari-${url.href}`;
  }

  if (/Android/i.test(userAgent)) {
    const path = `${url.host}${url.pathname}${url.search}`;
    const scheme = url.protocol.replace(':', '');
    const fallback = encodeURIComponent(url.href);
    return `intent://${path}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
  }

  return null;
}

const NAMED_IN_APP_BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Snapchat/i, 'Snapchat'],
  [/Instagram/i, 'Instagram'],
  [/BytedanceWebview|TikTok|musical_ly/i, 'TikTok'],
  [/Messenger|FB_IAB\/MESSENGER/i, 'Messenger'],
  [/FBAN|FBAV|FB_IAB|FB4A|FBIOS/i, 'Facebook'],
  [/WhatsApp/i, 'WhatsApp'],
];

export function inAppBrowserAppName(userAgent: string): string | null {
  return NAMED_IN_APP_BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1] ?? null;
}

export type SystemBrowser = 'safari' | 'chrome';

export function systemBrowserOf(userAgent: string): SystemBrowser | null {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'safari';
  if (/Android/i.test(userAgent)) return 'chrome';
  return null;
}
