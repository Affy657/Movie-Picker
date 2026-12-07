const STYLE_LINK = 'link[rel="stylesheet"], link[rel="preload"][as="style"]';

export function dropLinksToInlinedStyles(doc: Document, inlinedFiles: Iterable<string>): void {
  const inlined = new Set([...inlinedFiles].map((file) => `/${file}`));
  for (const link of doc.head.querySelectorAll(STYLE_LINK)) {
    if (inlined.has(link.getAttribute('href') ?? '')) link.remove();
  }
}
