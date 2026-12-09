const SOURCE_EXTENSION_RE = /\.(?:tsx?|mjs|cs)$/;

function importKey(path) {
  return path.replace(SOURCE_EXTENSION_RE, '').toLowerCase();
}

export function caseOnlyNameViolations(paths) {
  const byKey = new Map();
  for (const path of paths) {
    if (!SOURCE_EXTENSION_RE.test(path)) continue;
    const key = importKey(path);
    byKey.set(key, [...(byKey.get(key) ?? []), path]);
  }
  return [...byKey.values()]
    .filter((group) => group.length > 1)
    .map(
      (group) =>
        `${group.join(' and ')}: names that only differ by case resolve to the same import on Windows and macOS, rename one`
    );
}
