import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const ROADMAP_PATH = resolve(root, 'docs/roadmap.md');
const NEXT_MODULE_PATH = resolve(root, 'apps/web/src/app/pages/tech/generated/roadmapNext.ts');

const SECTIONS = [
  {
    col: 'encours',
    heading: '## 🚧 En cours',
    empty: 'Aucune entrée : la suivante est la première de Prochainement.\n',
  },
  { col: 'prochainement', heading: '## ⏭️ Prochainement', numbered: true },
  { col: 'backlog', heading: '## 💡 Backlog', byTheme: true },
  { col: 'pause', heading: '## ⏸️ En pause' },
  { col: 'rejetee', heading: '## 🗄️ Rejetée' },
];
const EMPTY_SECTION = "Rien pour l'instant.\n";
const FORBIDDEN_TYPOGRAPHY = /[—–·→]/;
const HIGH_PUNCTUATION_SPACE = / ([?!:;»])/g;
const OPENING_QUOTE_SPACE = /« /g;

function flatTicket(entry) {
  return entry.data && typeof entry.data === 'object'
    ? { id: entry.id, ...entry.data }
    : { ...entry };
}

function documentsOf(text) {
  const trimmed = text.trim();
  const lines = trimmed
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const singleDocument = lines.length === 1 || !lines[0].endsWith('}');
  return singleDocument ? [JSON.parse(trimmed)] : lines.map((line) => JSON.parse(line));
}

export function parseBoardExport(text) {
  const documents = documentsOf(text);
  if (documents.length === 1 && documents[0].meta) {
    const [single] = documents;
    return { meta: single.meta, tickets: (single.tickets ?? []).map(flatTicket) };
  }
  const meta = documents.find((document) => Array.isArray(document.themes));
  if (!meta) throw new Error('the export has no meta document (meta/board of the board database)');
  return { meta, tickets: documents.filter((document) => document !== meta).map(flatTicket) };
}

function byRank(a, b) {
  return a.rank - b.rank || a.title.localeCompare(b.title, 'fr');
}

function checkTypography(ticket, fields) {
  for (const field of fields) {
    const value = ticket[field];
    const found = typeof value === 'string' ? FORBIDDEN_TYPOGRAPHY.exec(value) : null;
    if (found)
      throw new Error(
        `ticket ${ticket.id}: ${field} holds "${found[0]}", which the repository forbids`
      );
  }
}

function entryLine(ticket, number) {
  checkTypography(ticket, ['title', 'desc']);
  const bullet = number ? `${number}. ` : '- ';
  return `${bullet}\`${ticket.size}\` **${ticket.title}** : ${ticket.desc}`;
}

function themesOf(meta, tickets) {
  const themes = [...(meta.themes ?? [])];
  for (const ticket of tickets) {
    if (ticket.col === 'backlog' && ticket.theme && !themes.includes(ticket.theme))
      themes.push(ticket.theme);
  }
  return themes;
}

function sectionBody(section, meta, tickets) {
  const inSection = tickets.filter((ticket) => ticket.col === section.col).sort(byRank);
  if (section.byTheme) {
    const blocks = themesOf(meta, tickets)
      .map((theme) => {
        const items = inSection.filter((ticket) => ticket.theme === theme);
        return items.length
          ? `### ${theme}\n\n${items.map((item) => entryLine(item)).join('\n')}\n`
          : null;
      })
      .filter(Boolean);
    return blocks.length ? blocks.join('\n') : EMPTY_SECTION;
  }
  if (!inSection.length) return section.empty ?? EMPTY_SECTION;
  return `${inSection.map((item, index) => entryLine(item, section.numbered ? index + 1 : 0)).join('\n')}\n`;
}

export function snapshotStamp(meta) {
  return `board modifié le ${meta.changedAt ?? 'inconnu'}`;
}

function generatedNote(meta) {
  return `> Ce fichier est une photo du board de la roadmap, régénérée par \`pnpm run roadmap:snapshot\` dans le commit de version de chaque livraison : il ne se modifie pas à la main. Dernière photo : ${snapshotStamp(meta)}.`;
}

function headerWithNote(previous, meta) {
  const sectionsStart = previous.indexOf(SECTIONS[0].heading);
  const header = sectionsStart < 0 ? previous : previous.slice(0, sectionsStart);
  const [title, ...rest] = header.split('\n');
  const body = rest.join('\n').replace(/^\n> [^\n]*\n/, '');
  return `${title}\n\n${generatedNote(meta)}\n${body}`;
}

export function roadmapMarkdown(previous, meta, tickets) {
  const sections = SECTIONS.map(
    (section) => `${section.heading}\n\n${sectionBody(section, meta, tickets)}`
  );
  return headerWithNote(previous, meta) + sections.join('\n---\n\n');
}

function frenchTypography(label) {
  return label
    .replaceAll("'", '’')
    .replace(HIGH_PUNCTUATION_SPACE, ' $1')
    .replace(OPENING_QUOTE_SPACE, '« ');
}

export function nextMilestone(tickets) {
  return tickets
    .filter((ticket) => ticket.col === 'prochainement')
    .sort(byRank)
    .map((ticket) => {
      for (const field of ['shortFr', 'shortEn']) {
        if (typeof ticket[field] !== 'string' || !ticket[field].trim()) {
          throw new Error(
            `ticket ${ticket.id} (${ticket.title}) is queued without ${field}, its label on the /tech page`
          );
        }
      }
      checkTypography(ticket, ['shortFr', 'shortEn']);
      return { fr: frenchTypography(ticket.shortFr.trim()), en: ticket.shortEn.trim() };
    });
}

function quoted(text) {
  return `'${text.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
}

export function nextMilestoneModule(items) {
  const lines = items.map((item) => `  { fr: ${quoted(item.fr)}, en: ${quoted(item.en)} },`);
  return [
    '// Generated by scripts/roadmap-snapshot.mjs from the roadmap board, do not edit by hand.',
    '',
    'export const ROADMAP_NEXT: readonly { fr: string; en: string }[] = [',
    ...lines,
    '];',
    '',
  ].join('\n');
}

function main(exportPath) {
  if (!exportPath) {
    console.error('usage: pnpm run roadmap:snapshot -- <board-export.json>');
    process.exit(1);
  }
  const { meta, tickets } = parseBoardExport(readFileSync(exportPath, 'utf8'));
  const next = nextMilestone(tickets);
  writeFileSync(ROADMAP_PATH, roadmapMarkdown(readFileSync(ROADMAP_PATH, 'utf8'), meta, tickets));
  writeFileSync(NEXT_MODULE_PATH, nextMilestoneModule(next));
  console.log(
    `docs/roadmap.md and the /tech queue written from the board (${snapshotStamp(meta)}), ${next.length} queued tickets`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2).find((argument) => argument !== '--'));
}
