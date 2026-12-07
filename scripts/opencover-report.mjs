import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function findOpenCoverReport(directory) {
  for (const entry of readdirSync(directory)) {
    const candidate = join(directory, entry);
    if (statSync(candidate).isDirectory()) {
      const found = findOpenCoverReport(candidate);
      if (found) return found;
    } else if (entry === 'coverage.opencover.xml') {
      return candidate;
    }
  }
  return null;
}
