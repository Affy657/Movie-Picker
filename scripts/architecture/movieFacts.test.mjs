import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import {
  FACT_FORMATTER_EXCEPTIONS,
  MOVIE_FACTS_MODULE,
  movieFactViolations,
  staleFactExceptionViolations,
} from './movieFacts.mjs';
import { root, webSrc } from './sources.mjs';

const probe = join(webSrc, 'features/library/components/Probe.tsx');

describe('facts of a title', () => {
  it('refuses a component that writes the runtime or the rating by itself', () => {
    const text = [
      "import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';",
      "import { formatTmdbVote } from '../../../shared/utils/formatTmdbVote';",
    ].join('\n');

    const violations = movieFactViolations(probe, text);

    assert.equal(violations.length, 2);
    assert.match(violations[0], /Probe\.tsx imports @\/shared\/utils\/formatRuntime: .*MovieFacts/);
  });

  it('accepts the facts module, its exceptions, the tests and the component that goes through it', () => {
    const formatter = "import { formatTmdbVote } from '@/shared/utils/formatTmdbVote';\n";

    assert.deepEqual(movieFactViolations(join(root, MOVIE_FACTS_MODULE), formatter), []);
    for (const path of FACT_FORMATTER_EXCEPTIONS.keys())
      assert.deepEqual(movieFactViolations(join(root, path), formatter), []);
    assert.deepEqual(
      movieFactViolations(join(webSrc, 'features/library/components/Probe.test.tsx'), formatter),
      []
    );
    assert.deepEqual(
      movieFactViolations(
        probe,
        "import MovieFacts from '@/features/movies/components/MovieFacts';\n"
      ),
      []
    );
  });

  it('refuses an exception that no longer formats a fact', () => {
    const [path] = FACT_FORMATTER_EXCEPTIONS.keys();
    const texts = new Map([[join(root, path), "import x from '@/shared/utils/posterUrl';\n"]]);

    assert.match(staleFactExceptionViolations(texts).join('\n'), /no longer formats/);
  });

  it('accepts exceptions that still format a fact', () => {
    const texts = new Map(
      [...FACT_FORMATTER_EXCEPTIONS.keys()].map((path) => [
        join(root, path),
        "import { formatRuntimeMinutes } from '@/shared/utils/formatRuntime';\n",
      ])
    );

    assert.deepEqual(staleFactExceptionViolations(texts), []);
  });
});
