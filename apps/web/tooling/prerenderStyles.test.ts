import { describe, expect, it } from 'vitest';
import { dropLinksToInlinedStyles } from './prerenderStyles';

function documentWith(head: string): Document {
  return new DOMParser().parseFromString(
    `<html><head>${head}</head><body></body></html>`,
    'text/html'
  );
}

describe('dropLinksToInlinedStyles', () => {
  it('drops the stylesheet and its preload once their rules are in the document', () => {
    const doc = documentWith(
      '<link rel="preload" as="style" href="/assets/App-1.css">' +
        '<link rel="stylesheet" crossorigin href="/assets/App-1.css">' +
        '<link rel="stylesheet" href="/assets/Other-2.css">' +
        '<link rel="modulepreload" href="/assets/App-1.js">'
    );

    dropLinksToInlinedStyles(doc, ['assets/App-1.css']);

    expect([...doc.head.querySelectorAll('link')].map((link) => link.getAttribute('href'))).toEqual(
      ['/assets/Other-2.css', '/assets/App-1.js']
    );
  });
});
