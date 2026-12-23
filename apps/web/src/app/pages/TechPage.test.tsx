import { afterEach, describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import TechPage from '@/app/pages/TechPage';
import { TECH_METRICS, TECH_METRICS_BUILD_DATE } from '@/app/pages/tech/generated/techMetrics';
import { TECH_PAGE_LAST_UPDATE } from '@/app/pages/tech/lastUpdate';
import { LINKEDIN_PROFILE_URL, SOURCE_REPOSITORY_URL } from '@/app/pages/tech/externalProfiles';
import { ACCOUNT_DELETION_COLLECTIONS } from '@/app/pages/tech/TechDiagrams';
import { TECH_POINTS } from '@/app/pages/tech/techPoints';
import { techFormat } from '@/app/pages/tech/techFormat';
import { techFr } from '@/shared/i18n/locales/techFr';
import { techEn } from '@/shared/i18n/locales/techEn';
import { SITE_URL } from '@/shared/seo/siteMeta';
import { ROUTES } from '@/app/routes';
import deleteAccountHandler from '../../../../api-dotnet/MoviePicker.Api.Application/UseCases/Auth/DeleteAccountHandler.cs?raw';

const REPOSITORY_FILES = new Set(
  Object.keys(
    import.meta.glob(
      [
        '../../../../../apps/api-dotnet/MoviePicker.Api.Application/UseCases/**/*.cs',
        '../../../../../apps/api-dotnet/MoviePicker.Api.IntegrationTests/*.cs',
        '../../../../../apps/api-dotnet/MoviePicker.Api.Tests/**/*.cs',
        '../../../../../apps/web/src/shared/api/*.ts',
        '../../../../../scripts/**/*.mjs',
        '../../../../../.github/workflows/*.yml',
        '../../../../../docs/adr/*.md',
        '../../../../../.claude/skills/*/SKILL.md',
        '../../../../../AGENTS.md',
      ],
      { query: '?url' }
    )
  ).map((file) => new URL(file, 'file:///repository/apps/web/src/app/pages/').pathname.slice(12))
);

const PROJECT_REFERENCES = new Map(
  Object.entries(
    import.meta.glob<string>(
      '../../../../../apps/api-dotnet/MoviePicker.Api{,.Domain,.Application,.Infrastructure}/*.csproj',
      { query: '?raw', import: 'default', eager: true }
    )
  ).map(([file, project]) => [
    file.split('/').at(-1)?.replace('.csproj', ''),
    /<ProjectReference Include="[^"]*\\([\w.]+)\.csproj"/.exec(project)?.[1],
  ])
);

const exact = { normalizer: (text: string) => text };

function renderTechPage() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[ROUTES.tech]}>
        <TechPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function techTexts(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (node && typeof node === 'object') return Object.values(node).flatMap(techTexts);
  return [];
}

function region(name: string): HTMLElement {
  return screen.getByRole('region', { name });
}

afterEach(() => {
  localStorage.removeItem('moviepicker-locale');
});

describe('TechPage', () => {
  it('opens on its title and declares its canonical address', () => {
    renderTechPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(techFr.hero.title);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      `${SITE_URL}${ROUTES.tech}`
    );
  });

  it('links the author profile, the source code and the app from the header', () => {
    renderTechPage();

    expect(screen.getByRole('link', { name: techFr.hero.linkedinAria })).toHaveAttribute(
      'href',
      LINKEDIN_PROFILE_URL
    );
    expect(screen.getByRole('link', { name: techFr.hero.sourceAria })).toHaveAttribute(
      'href',
      SOURCE_REPOSITORY_URL
    );
    expect(screen.getByRole('link', { name: techFr.hero.tryApp })).toHaveAttribute(
      'href',
      ROUTES.howItWorks
    );
    const header = screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement;
    expect(within(header).getByRole('link', { name: techFr.hero.apiDocs })).toHaveAttribute(
      'href',
      ROUTES.apiDocs
    );
  });

  it('opens the API documentation from the number of HTTP routes', () => {
    renderTechPage();
    const figures = screen.getByRole('list', { name: techFr.hero.metricsLabel });

    expect(
      within(figures).getByRole('link', { name: new RegExp(techFr.hero.metricEndpoints) })
    ).toHaveAttribute('href', ROUTES.apiDocs);
  });

  it('links the OpenAPI contract point to the API documentation', () => {
    renderTechPage();
    const article = screen.getByRole('article', { name: techFr.points.contract.title });

    expect(
      within(article).getByRole('link', { name: techFr.points.contract.page })
    ).toHaveAttribute('href', ROUTES.apiDocs);
  });

  it('shows the project figures measured at build time', () => {
    renderTechPage();
    const figures = screen.getByRole('list', { name: techFr.hero.metricsLabel });
    const format = techFormat('fr');

    for (const value of [TECH_METRICS.testCases, TECH_METRICS.endpoints, TECH_METRICS.releases]) {
      expect(within(figures).getByText(format.number(value), exact)).toBeInTheDocument();
    }
    expect(within(figures).getAllByRole('listitem')).toHaveLength(4);
  });

  it('shows a capture of the app with a description', () => {
    renderTechPage();

    const capture = screen.getByRole('img', { name: techFr.hero.captureAlt });
    expect(capture).toHaveAttribute('width');
    expect(capture).toHaveAttribute('height');
    expect(screen.getByText(techFr.hero.captureCaption, exact)).toBeInTheDocument();
  });

  it('reads the versions of the stack in the build measures', () => {
    renderTechPage();
    const cells = region(techFr.technologies.title).textContent ?? '';

    expect(cells).toContain(`.NET ${TECH_METRICS.dotnetMajor}`);
    expect(cells).toContain(`React ${TECH_METRICS.reactMajor}`);
    expect(cells).toContain(`TypeScript ${TECH_METRICS.typescriptMajor}`);
    expect(cells).toContain(`Vite ${TECH_METRICS.viteMajor}`);
    expect(cells).toContain(`${TECH_METRICS.mongoIndexes} index dont ${TECH_METRICS.ttlIndexes}`);
  });

  it('draws the architecture as a described figure', () => {
    renderTechPage();
    const section = region(techFr.architecture.title);
    const diagram = within(section).getByRole('img', { name: techFr.architecture.diagramLabel });

    for (const node of ['Firebase Hosting', 'Cloud Scheduler', 'MongoDB Atlas']) {
      expect(diagram).toHaveTextContent(node);
    }
    expect(diagram).toHaveTextContent(`${TECH_METRICS.endpoints} routes HTTP`);
  });

  it('presents every technical point as labelled facts, a diagram and links to its code', () => {
    renderTechPage();
    const section = region(techFr.points.title);
    const points = within(section).getAllByRole('article');

    expect(points).toHaveLength(TECH_POINTS.length);
    for (const [index, point] of TECH_POINTS.entries()) {
      const article = points[index] as HTMLElement;
      const strings = techFr.points[point.id];
      expect(within(article).getByRole('heading', { level: 3 })).toHaveTextContent(strings.title);
      expect([...article.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(
        point.facts.map((fact) => techFr.points[fact])
      );
      expect(
        within(article).getByRole('figure', { name: strings.diagramLabel })
      ).toBeInTheDocument();
      const code = within(article).getByRole('list', {
        name: `Code\u00a0: ${strings.title}`,
      });
      expect(within(code).getAllByRole('link')).toHaveLength(
        point.code.length + (point.page ? 1 : 0)
      );
    }
  });

  it('links every code reference to a file or folder of the repository', () => {
    const missing = TECH_POINTS.flatMap((point) => point.code).filter((path) =>
      path.endsWith('/')
        ? ![...REPOSITORY_FILES].some((file) => file.startsWith(path))
        : !REPOSITORY_FILES.has(path)
    );

    expect(missing).toEqual([]);
  });

  it('points the code links to the master branch of the repository', () => {
    renderTechPage();
    const section = region(techFr.points.title);
    const pageLinks = new Set(TECH_POINTS.flatMap((point) => (point.page ? [point.page] : [])));
    const hrefs = within(section)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href') ?? '')
      .filter((href) => !pageLinks.has(href));

    for (const href of hrefs) {
      expect(href).toMatch(new RegExp(`^${SOURCE_REPOSITORY_URL}/(blob|tree)/master/[^\\s]+[^/]$`));
    }
  });

  it('draws the server projects in the order they reference each other', () => {
    renderTechPage();
    const diagram = screen.getByRole('figure', { name: techFr.points.hexagonal.diagramLabel });
    const drawn = within(diagram)
      .getAllByRole('listitem')
      .map((item) => item.querySelector('span > span')?.textContent);

    const chain: string[] = [];
    let next: string | undefined = 'MoviePicker.Api';
    while (next) {
      chain.push(next);
      next = PROJECT_REFERENCES.get(next);
    }
    expect(chain).toHaveLength(PROJECT_REFERENCES.size);
    expect(drawn).toEqual(chain.map((name) => name.split('.').at(-1)));
  });

  it('draws the account deletion with as many collections as its handler writes', () => {
    renderTechPage();
    const repositories = new Set(
      [...deleteAccountHandler.matchAll(/private readonly (I\w+Repository) /g)].map(
        ([, port]) => port
      )
    );
    const diagram = screen.getByRole('figure', {
      name: techFr.points.deletion.diagramLabel,
    });
    const collections = within(diagram).getByRole('list', {
      name: techFr.points.deletion.collectionsLabel,
    });

    expect(ACCOUNT_DELETION_COLLECTIONS).toHaveLength(repositories.size);
    expect(
      within(collections)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual([...ACCOUNT_DELETION_COLLECTIONS]);
  });

  it('shows the two concurrent transactions, the second one retried and refused', () => {
    renderTechPage();
    const diagram = screen.getByRole('figure', {
      name: techFr.points.concurrency.diagramLabel,
    });
    const second = within(diagram).getByRole('list', {
      name: techFr.points.concurrency.transactionB,
    });

    expect(second.textContent).toContain(techFr.points.concurrency.conflict);
    expect(second.textContent).toContain(techFr.points.concurrency.full);
  });

  it('quantifies the security and the blocking thresholds with build measures', () => {
    renderTechPage();

    expect(region(techFr.security.title)).toHaveTextContent(
      `${TECH_METRICS.rateLimitPolicies} politiques`
    );
    const thresholds = region(techFr.thresholds.title);
    expect(thresholds).toHaveTextContent(String(TECH_METRICS.integrationTestCases));
    expect(thresholds).toHaveTextContent(`${TECH_METRICS.lighthousePages} pages`);
    expect(thresholds.textContent).toContain(
      `${TECH_METRICS.coverageLines}\u00a0% / ${TECH_METRICS.apiCoverageLines}\u00a0%`
    );
    expect(thresholds.textContent).toContain(`${TECH_METRICS.mutationScoreFloor}\u00a0%`);
    expect(thresholds).toHaveTextContent(/score de mutation exigé sur le domaine/);
    expect(thresholds).toHaveTextContent(String(TECH_METRICS.propertyTests));
    expect(thresholds).toHaveTextContent(/propriétés du domaine vérifiées sur 100 cas tirés/);
  });

  it('lists every technical choice with its reason and its trade-off', () => {
    renderTechPage();
    const choices = region(techFr.choices.title);

    expect(
      within(choices)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual([
      techFr.choices.database,
      techFr.choices.session,
      techFr.choices.hosting,
      techFr.choices.front,
    ]);
    expect([...choices.querySelectorAll('dt')].map((term) => term.textContent)).toEqual(
      Array.from({ length: 4 }, () => [techFr.choices.reason, techFr.choices.tradeoff]).flat()
    );
  });

  it('closes on the number of releases and a link to the release notes', () => {
    renderTechPage();

    expect(
      screen.getByText(new RegExp(`^${TECH_METRICS.releases} versions publiées`))
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: techFr.closingLink })).toHaveAttribute(
      'href',
      ROUTES.releaseNotes
    );
  });

  it('renders the whole page at once, for the prerendering', () => {
    const { container } = renderTechPage();

    expect(container.querySelector('[data-render-pending]')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.id)).toEqual([
      'technologies',
      'architecture',
      'points',
      'security',
      'operations',
      'thresholds',
      'choices',
    ]);
  });

  it('formats every number in the reader language', () => {
    localStorage.setItem('moviepicker-locale', 'en');
    renderTechPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(techEn.hero.title);
    const figures = screen.getByRole('list', { name: techEn.hero.metricsLabel });
    expect(
      within(figures).getByText(techFormat('en').number(TECH_METRICS.testCases), exact)
    ).toBeInTheDocument();
  });

  it('leaks no unresolved translation key', () => {
    renderTechPage();

    expect(document.body.textContent).not.toMatch(/tech\.[a-z]+\.[a-zA-Z.]+/);
  });

  it('writes French with typographic apostrophes and no dash as punctuation', () => {
    for (const text of techTexts(techFr)) {
      expect(text).not.toMatch(/'/);
      expect(text).not.toMatch(/[–—·→]/);
    }
  });

  it('shows the date of the last review, kept by hand, and the build date', () => {
    renderTechPage();
    const format = techFormat('fr');

    expect(
      screen.getByText(
        new RegExp(
          `relu le ${format.date(TECH_PAGE_LAST_UPDATE)}.*build du ${format.date(TECH_METRICS_BUILD_DATE)}`
        )
      )
    ).toBeVisible();
  });

  it('keeps the review date in ISO format and never in the future', () => {
    expect(TECH_PAGE_LAST_UPDATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const update = new Date(`${TECH_PAGE_LAST_UPDATE}T00:00:00Z`);
    expect(Number.isNaN(update.getTime())).toBe(false);
    expect(update.getTime()).toBeLessThanOrEqual(Date.now());
  });
});
