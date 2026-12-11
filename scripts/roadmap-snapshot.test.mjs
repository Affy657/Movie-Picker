import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  nextMilestone,
  nextMilestoneModule,
  parseBoardExport,
  roadmapMarkdown,
  snapshotStamp,
} from './roadmap-snapshot.mjs';

const HEADER = '# Roadmap de Movie Picker\n\nLe backlog du projet.\n\n---\n\n';
const PREVIOUS = `# Roadmap de Movie Picker\n\n> Ce fichier est une photo du board, board modifié le 2026-12-01T00:00:00.000Z.\n\nLe backlog du projet.\n\n---\n\n## 🚧 En cours\n\nAncien contenu.\n`;

function ticket(id, fields) {
  return { id, title: id, desc: 'une description.', size: 'M', theme: null, rank: 1000, ...fields };
}

const META = {
  themes: ['Fiches films', 'Profil et social'],
  changedAt: '2026-12-11T18:20:00.000Z',
};

const TICKETS = [
  ticket('second', {
    col: 'prochainement',
    rank: 2000,
    size: '?',
    shortFr: 'Le second',
    shortEn: 'The second',
  }),
  ticket('first', {
    col: 'prochainement',
    rank: 1000,
    shortFr: 'Le premier',
    shortEn: 'The first',
  }),
  ticket('social', { col: 'backlog', theme: 'Profil et social', rank: 1000 }),
  ticket('fiche-b', { col: 'backlog', theme: 'Fiches films', rank: 2000, size: 'L' }),
  ticket('fiche-a', { col: 'backlog', theme: 'Fiches films', rank: 1000 }),
  ticket('paused', { col: 'pause' }),
  ticket('rejected', { col: 'rejetee' }),
  ticket('shipped', { col: 'livre' }),
];

describe('parseBoardExport', () => {
  it('reads the lines the board database answers with, tickets under data and the meta document as is', () => {
    const board = parseBoardExport(
      [
        JSON.stringify({ themes: META.themes, changedAt: META.changedAt }),
        JSON.stringify({ data: { col: 'prochainement', title: 'First' }, id: 'first', version: 3 }),
        '',
      ].join('\n')
    );

    assert.deepEqual(board.tickets, [{ id: 'first', col: 'prochainement', title: 'First' }]);
    assert.equal(board.meta.changedAt, META.changedAt);
  });

  it('reads a single document holding meta and tickets', () => {
    const board = parseBoardExport(
      JSON.stringify({ meta: META, tickets: [{ id: 'first', col: 'backlog', title: 'First' }] })
    );

    assert.deepEqual(board.tickets, [{ id: 'first', col: 'backlog', title: 'First' }]);
    assert.deepEqual(board.meta.themes, META.themes);
  });

  it('refuses an export without the board meta document', () => {
    assert.throws(
      () => parseBoardExport(JSON.stringify({ data: { col: 'backlog' }, id: 'x' })),
      /meta/
    );
  });
});

describe('roadmapMarkdown', () => {
  const markdown = roadmapMarkdown(HEADER, META, TICKETS);

  it('says right under the title that the file is generated from the board', () => {
    const [title, , note] = markdown.split('\n');

    assert.equal(title, '# Roadmap de Movie Picker');
    assert.match(note, /^> .*board de la roadmap.*ne se modifie pas à la main/);
    assert.ok(note.includes(snapshotStamp(META)));
  });

  it('keeps the principles written in the repository and replaces the previous photo and its note', () => {
    const again = roadmapMarkdown(PREVIOUS, META, TICKETS);

    assert.equal(again, markdown);
  });

  it('numbers the queue in rank order', () => {
    assert.match(
      markdown,
      /## ⏭️ Prochainement\n\n1\. `M` \*\*first\*\* : une description\.\n2\. `\?` \*\*second\*\*/
    );
  });

  it('groups the backlog by theme in the board order, best ranked first', () => {
    const backlog = markdown.split('## 💡 Backlog')[1].split('\n---')[0];

    assert.equal(
      backlog,
      '\n\n### Fiches films\n\n- `M` **fiche-a** : une description.\n- `L` **fiche-b** : une description.\n\n### Profil et social\n\n- `M` **social** : une description.\n'
    );
  });

  it('marks an empty section and leaves shipped tickets out', () => {
    assert.match(
      markdown,
      /## 🚧 En cours\n\nAucune entrée : la suivante est la première de Prochainement\.\n/
    );
    assert.match(markdown, /## ⏸️ En pause\n\n- `M` \*\*paused\*\*/);
    assert.match(markdown, /## 🗄️ Rejetée\n\n- `M` \*\*rejected\*\*/);
    assert.doesNotMatch(markdown, /shipped/);
  });

  it('refuses typography the repository forbids', () => {
    const dashed = [
      ticket('dash', { col: 'backlog', theme: 'Fiches films', desc: 'avant — après' }),
    ];

    assert.throws(() => roadmapMarkdown(HEADER, META, dashed), /dash.*—/);
  });
});

describe('nextMilestone', () => {
  it('lists the queue in rank order with its French and English labels', () => {
    assert.deepEqual(nextMilestone(TICKETS), [
      { fr: 'Le premier', en: 'The first' },
      { fr: 'Le second', en: 'The second' },
    ]);
  });

  it('sets French apostrophes and the no-break space before high punctuation', () => {
    const queue = [
      ticket('q', {
        col: 'prochainement',
        shortFr: "L'avis du groupe ?",
        shortEn: "The group's say?",
      }),
    ];

    assert.deepEqual(nextMilestone(queue), [{ fr: 'L’avis du groupe ?', en: "The group's say?" }]);
  });

  it('names a queued ticket that has no label for the /tech page', () => {
    const queue = [ticket('Page de groupe', { col: 'prochainement', shortFr: 'Page de groupe' })];

    assert.throws(() => nextMilestone(queue), /Page de groupe.*shortEn/);
  });
});

describe('nextMilestoneModule', () => {
  it('writes the labels as a typed constant', () => {
    assert.equal(
      nextMilestoneModule([{ fr: 'Page d’un groupe', en: "Group's page" }]),
      "// Generated by scripts/roadmap-snapshot.mjs from the roadmap board, do not edit by hand.\n\nexport const ROADMAP_NEXT: readonly { fr: string; en: string }[] = [\n  { fr: 'Page d’un groupe', en: 'Group\\'s page' },\n];\n"
    );
  });
});
