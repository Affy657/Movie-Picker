import type { TechStrings } from './techFr';

export const techEn: TechStrings = {
  seoTitle: 'Engineering dossier',
  seoDescription:
    'How Movie Picker is built: architecture, API contract, tests, delivery pipeline and working method.',
  ogImageAlt: 'Movie Picker engineering dossier',
  railTitle: 'Contents',
  signature: 'Adrien Morand.',
  signatureText:
    'A personal project designed, built and operated alone, from the first line to production. Figures are measured in the repository at build time, not estimated.',
  hero: {
    eyebrow: 'Technical dossier',
    title: 'How Movie Picker is built',
    byline: 'By Adrien Morand, backend .NET developer',
    sourceLink: 'Source code on GitHub',
    sourceLinkAria: 'Source code on GitHub, new tab',
    lead: 'Movie Picker helps a group pick a film without spending the evening on it: everyone proposes, everyone votes, a wheel settles it. I started it in February 2026 for a real need among the people around me, and it was never meant to go beyond a small tool. It became a platform, then my final master project, and the service is now live, open to the public, and maintained by me alone.',
    leadIntent:
      'Since April, my group of friends has used it almost every week: more than 40 movie nights so far. It is also my testing ground: I cover the whole chain, from business need to production, and the product evolves with the feedback of the people who use it.',
    metricLines: 'lines of code',
    metricLinesDetail: 'of which {{share}}% tests',
    metricLinesHint:
      'Non-blank lines of the front-end .ts, .tsx and .css files and of the server .cs files, tests included, generated code left out (API contract types, these figures). Counted at build time, rounded to the thousand.',
    metricEndpoints: 'HTTP routes',
    metricEndpointsHint:
      '[HttpGet], [HttpPost] and similar attributes, counted across the server controllers.',
    metricTests: 'automated tests',
    metricTestsHint:
      'Test cases declared in the repository, counted at build time: {{web}} on the front end, {{api}} on the server and {{e2e}} end to end, spread across {{files}} files. It is the sum of the three tiers of the pyramid in the Tests section.',
    metricCommits: 'commits',
    metricCommitsHint:
      'Commits on the main branch since the first day of the project, counted at build time.',
    metricMonths: 'of development',
    metricMonthsUnit: 'months',
    metricMonthsHint:
      'Full months elapsed since the very first commit in the repository, computed at build time.',
    metricCoverage: 'of required coverage',
    metricCoverageUnit: '%',
    metricCoverageHint:
      'Share of lines the front-end tests must cover. Below that threshold the integration pipeline fails and nothing ships to production.',
    stamp: 'Document updated on {{update}}, figures measured at the build of {{build}}',
  },
  summary: {
    title: 'In one minute',
    item1:
      'A live product, open to the public, designed, built and operated alone since February 2026, with an AI assistant whose role is described in section {{method}}.',
    item2:
      'A React and TypeScript front end shipped as static files, a .NET 10 API with a hexagonal architecture on Cloud Run, a MongoDB Atlas database, and between them an OpenAPI contract that continuous integration checks.',
    item3:
      '{{tests}} automated tests, from unit tests to Playwright journeys on a real MongoDB, a minimum coverage that blocks the delivery, and SonarCloud held at zero issues.',
    item4:
      'Nothing ships without green continuous integration: staging then production, infrastructure described in Terraform, keyless cloud identities, backups restored every night to be checked, rollback without rebuilding.',
    item5:
      'Technical choices come with their cost when they have one, and what is left to do is named: section {{trajectory}} lists the work still open.',
  },
  figure: {
    scrollHint: 'Swipe',
    regionLabel: 'Diagram: {{title}}',
  },
  nav: {
    architecture: 'Architecture',
    choices: 'Technical choices',
    ui: 'Front end',
    server: 'Server',
    contract: 'The contract',
    data: 'Data model',
    feature: 'One feature',
    tests: 'Tests',
    ci: 'Continuous integration',
    infra: 'Infrastructure',
    quality: 'Measurements',
    production: 'Security',
    method: 'Working method',
    trajectory: 'Trajectory',
  },
  architecture: {
    title: 'Two applications, one clean boundary',
    lead: 'A static front on a CDN, a containerised API, a managed database. What matters: the boundary between them is a contract, not a habit.',
    caption:
      'The blue line is the only path between the front and the server. Dashed arrows follow the direction of the call.',
    structureHeading: 'How the two halves hold together',
    boundary: 'Boundary',
    boundaryValue:
      'The server exposes {{endpoints}} HTTP endpoints; the front only goes through the /api/v1 ones, described by a contract the pipeline replays on every push.',
    boundaryHint:
      'No direct database access from the browser: everything goes through those routes, and the contract makes the boundary verifiable.',
    stateless: 'Nothing that lives in memory alone',
    statelessValue:
      'The host can start up to five instances of the server, so nothing that must last lives inside the process: no session, no timer, no background job. What does live there is a disposable copy of the database: sessions, kept 30 seconds before being read again, TMDB entries, and the live feed of a movie night, which reads its document again every second while a participant listens.',
    statelessHint:
      'The keys that sign cookies are stored in the database, which avoids signing everyone out on each deployment. The price of those copies is known: a revoked session stays valid for up to 30 seconds on the other instances.',
    deploys: 'Two deployments',
    deploysValue:
      'The front ships to the CDN, the server as a container image, and the server first: a published front never talks to a server older than itself.',
    deploysHint:
      'Two separate steps in the pipeline: a styling fix does not redeploy the server, but one half only ships alone when the other has not changed since the served version.',
    servicesHeading: 'The outside services wired to the server',
    servicesNote:
      'None of them is required for the service to work: each has a defined behaviour when its key is missing or when it stops answering, and the server starts without them.',
    tmdb: 'TMDB',
    tmdbValue:
      'Metadata, genres and posters. Entries and posters are cached, and an outage is remembered for a few minutes rather than retried on every request.',
    tmdbHint:
      'The Movie Database, the open catalogue supplying titles, synopses, genres and posters.',
    letterboxd: 'Letterboxd',
    letterboxdValue:
      'Watchlist and watched films imported from the public profile. With no public API the page is read as it is, once every 24 hours per account: the whole watchlist, and for watched films the one page Letterboxd still serves, topped up by the diary. The full history comes through the Letterboxd export file, read on the server then imported in batches of 50.',
    letterboxdHint:
      "A social network for film lovers: a profile's public list is read, then matched against the catalogue.",
    oauth: 'Google, GitHub',
    oauthValue:
      'Delegated sign-in. An unconfigured provider disappears from the screen instead of failing, and password sign-in stays available.',
    oauthHint:
      'Delegated identity: the password stays with the provider, the application only ever receives a token.',
    push: 'Web Push',
    pushValue:
      'Browser notifications, VAPID protocol. A subscription the browser reports as expired is deleted from the database on the first send that meets it.',
    pushHint: 'VAPID signs every notification so the browser can prove which server it came from.',
    email: 'Resend',
    emailValue:
      'Sends the password reset emails. With no key configured the message goes to the server logs instead of breaking startup.',
    emailHint:
      'A transactional sending service: the email leaves through an API call rather than a mail server to administer.',
    kofi: 'Ko-fi',
    kofiValue:
      'Donations. Ko-fi calls the server: the call carries a shared token, it is rate limited, and it is refused when the token does not match.',
    kofiHint:
      'A donation platform for creators; a confirmed contribution then shows as a badge on the profile.',
    scheduler: 'Cloud Scheduler',
    schedulerValue:
      'Calls the server on a fixed schedule: every 30 minutes for the movie night reminders, every five hours to reload the home page catalogue, every night for the recurring nights then for the finished ones, and every morning for the rating reminder. The routes are open on the internet: every call carries a token signed by Google for the scheduler identity, which the server verifies, and a failed call is retried three times.',
    schedulerHint:
      'Google Cloud scheduler: it calls an address at the appointed time, which replaces a timer living inside the server.',
    issues: 'GitHub Issues',
    issuesValue:
      'A suggestion sent from the app opens an issue. With no token the send is skipped and logged rather than returned as an error.',
    issuesHint: "GitHub's bug tracker, fed directly by the suggestion form inside the application.",
  },
  trajectory: {
    title: '{{months}} months, {{shipped}} stages shipped',
    lead: '{{commits}} commits since February 2026. Up to V1.7, every milestone reached production before the next one opened; since then, every improvement ships on its own. The last {{planned}} markers are the plan ahead, not work already done.',
    plannedBadge: 'ahead',
    currentBadge: 'in progress',
    unplannedSpan: 'The backlog',
    unplannedDetail:
      'Some thirty ideas sorted by theme, with no date and no version number. Each one is picked up when real usage calls for it.',
    techHeading: 'The open technical work',
    sharedCache: 'Cache shared across instances',
    sharedCacheHint:
      'TMDB searches and entries still live in the memory of each instance: two instances repeat the same call, and a restart starts cold. The home page, the collections and the film enrichment already go through a shared cache in the database, the model to follow for the rest.',
    containerTwice: 'The container described in two places',
    containerTwiceHint:
      'The mounted secrets and the server variables are described in the deployment pipeline and in Terraform, which alone describes the five scheduled jobs; as long as the version travels as a variable rather than in the image, the pipeline rules and the description follows.',
    sentryToken: 'One repository token remains',
    sentryTokenHint:
      'Everything else is keyless; the token that uploads source maps to Sentry is still a repository secret, to be moved behind an environment.',
    scopedAccess: 'Three accesses wider than their use',
    scopedAccessHint:
      'The GitHub token the server uses to open issues, the database user the API and the backup share, and the publishing right of the staging, which the hosting cannot confine to one site, exceed what they serve. All three fixes go through a console and are written down step by step.',
    hindsightHeading: 'What I would do differently',
    hindsightStackTitle: 'Start on .NET from day one',
    hindsightStackText:
      'The server started in Node and Express, then was rewritten in ASP.NET Core a month later. The same-contract rewrite went well, but that month would have served the product.',
    hindsightMobileTitle: 'One app before two',
    hindsightMobileText:
      'An Expo app was brought to parity with the website, then frozen in May 2026: the PWA already covered the use, and every feature was paid for twice.',
    hindsightAccountsTitle: 'The host is an account, not a link',
    hindsightAccountsText:
      'The first movie nights gave host rights to a token carried in the URL. Replacing it with accounts took a migration, and the API still ignores the old header so that cached front ends keep working.',
    hindsightNamingTitle: 'Settle the API conventions before the first client',
    hindsightNamingText:
      'Movie night responses still carry _id, inherited from the Node API, where newer ones say id: a published route can no longer be renamed without living twice for a release.',
    techLead: 'What is not done, named rather than left unsaid.',
    mvpWhen: 'February 2026',
    mvpWhat: 'MVP',
    mvpDetail:
      'The whole journey of a movie night, from the share link to the drawn film. The deployment pipeline exists before the first feature does.',
    mvpHint:
      'The goal was to validate the journey, not the technology: production exists from the first days.',
    mvpItem1: 'Create a night',
    mvpItem2: 'Propose and vote',
    mvpItem3: 'Wheel draw',
    mvpItem4: 'Share link',
    mvpItem5: 'Automated deployment',
    dotnetWhen: 'March 2026',
    dotnetWhat: 'Server migration',
    dotnetDetail:
      'Node and Express replaced by ASP.NET Core without changing a single route or JSON field. The front end acts as the witness and does not move.',
    dotnetHint:
      'The switch happens at an identical contract: if the front end keeps working untouched, the migration succeeded.',
    dotnetItem1: 'ASP.NET Core',
    dotnetItem2: 'Identical routes',
    dotnetItem3: 'Layered architecture',
    dotnetItem4: 'Docker image',
    v1When: 'May 2026',
    v1What: 'V1',
    v1Detail:
      'The demo becomes a service: accounts, host settings, two languages, and a pipeline that can refuse a push.',
    v1Hint:
      'The first milestone where a machine, not a review, decides whether code reaches production.',
    v1Item1: 'Accounts and password reset',
    v1Item2: 'Host settings',
    v1Item3: 'Already seen marker',
    v1Item4: 'Streaming availability',
    v1Item5: 'Dark theme',
    v1Item6: 'French and English',
    v1Item7: 'Blocking static analysis',
    v11When: 'May 2026',
    v11What: 'V1.1',
    v11Detail:
      'Richer film sheets, direct links into the streaming platforms, and the first notifications outside the tab.',
    v11Hint:
      'A comfort milestone: little new structure, a lot of perceived value on the user side.',
    v11Item1: 'Rating, runtime, trailer',
    v11Item2: 'Direct streaming links',
    v11Item3: 'Past nights',
    v11Item4: 'Custom accent colour',
    v11Item5: 'VAPID push notifications',
    v11Item6: 'Installable app',
    v12When: 'June 2026',
    v12What: 'V1.2',
    v12Detail:
      'The social side arrives, and consent arrives with it: no third-party script loads before an explicit choice.',
    v12Hint: 'The consent banner is put in place before analytics, never the other way round.',
    v12Item1: 'Public profiles',
    v12Item2: 'Following between members',
    v12Item3: 'In-app notifications',
    v12Item4: 'Profile statistics',
    v12Item5: 'Granular consent',
    v12Item6: 'Product analytics',
    v13When: 'June to July 2026',
    v13What: 'V1.3',
    v13Detail:
      'The wheel becomes a real wheel, the account becomes exportable and deletable, and accessibility is audited screen by screen.',
    v13Hint:
      'A regulatory milestone: the product can be opened to third parties without legal debt.',
    v13Item1: 'Animated wheel',
    v13Item2: 'GDPR export and deletion',
    v13Item3: 'Advanced search',
    v13Item4: 'Rent and buy',
    v13Item5: 'Night page redesign',
    v13Item6: 'Audited accessibility',
    v13Item7: 'Error capture',
    v14When: 'August 2026',
    v14What: 'V1.4',
    v14Detail:
      'The product opens outwards: delegated identities, a personal library and data imported from a third-party service.',
    v14Hint:
      'The largest milestone by volume: five new product surfaces and three external integrations.',
    v14Item1: 'Personal watchlist',
    v14Item2: 'Letterboxd sync',
    v14Item3: 'Google and GitHub sign-in',
    v14Item4: 'Manual winner pick',
    v14Item5: 'Ko-fi donations',
    v14Item6: 'Night streak',
    v14Item7: 'Suggest an idea',
    v15When: 'September 2026',
    v15What: 'V1.5',
    v15Detail:
      'Interface values become a closed set checked by a script, and the site root becomes a public page again.',
    v15Hint:
      'Interface rules move from a document to a script: a hard-coded value now fails the build.',
    v15Item1: 'Closed design tokens',
    v15Item2: 'Automated CSS checks',
    v15Item3: 'Shared primitives',
    v15Item4: 'Rebuilt public home',
    v15Item5: 'This technical dossier',
    v16When: 'September 2026',
    v16What: 'V1.6',
    v16Detail:
      'The social loop opened in V1.2 closes and the movie night becomes a ritual: it repeats, replays from a template and can crown several films.',
    v16Hint:
      'Tournament mode left this milestone for the backlog: on its own it cost more than the five other items combined.',
    v16Item1: 'User search',
    v16Item2: 'Recurring nights',
    v16Item3: 'Night templates',
    v16Item4: 'Several winners',
    v16Item5: 'Adjustable vote budget',
    v16Item6: "Another account's watchlist",
    v17When: 'November 2026',
    v17What: 'V1.7',
    v17Detail:
      'The loop closes after the night: everyone rates the film they watched, the recap gets shared and brings in new hosts, and the profile becomes personal.',
    v17Hint:
      'Rating and sharing were the two steps of the journey where the app still did nothing, and sharing is the only one that brings people in from outside.',
    v17Item1: 'Rate a watched film',
    v17Item2: 'Next-day reminder',
    v17Item3: 'Public recap page',
    v17Item4: 'Story sharing',
    v17Item5: 'Top 3 favourite films',
    v17Item6: 'Profile picture',
    v17Item7: 'Watchlist random pick',
    since17When: 'November 2026',
    since17What: 'After V1.7',
    since17Detail:
      'Some forty versions shipped one by one: the movie night updates live, lists multiply and get shared, friends meet in groups with their own ranking, and a single search covers the whole site.',
    since17Hint:
      'Shipped in continuous flow, each with its own version number; the release notes, linked in the footer, detail them one by one.',
    since17Item1: 'A page per film',
    since17Item2: 'Live movie night',
    since17Item3: 'My lists',
    since17Item4: 'Friend groups',
    since17Item5: 'Group ranking',
    since17Item6: 'Profile statistics',
    since17Item7: 'Global search',
    flowWhen: 'Since November 2026',
    flowWhat: 'Continuous flow',
    flowDetail:
      'No more milestones: every improvement reaches production the day it is ready, with its own version number, computed from the changelog.',
    flowHint:
      'A version is no longer a promise of content but a record of what is actually live: the tag and the release are only created when production is deployed.',
    flowItem1: 'One version per delivery',
    flowItem2: 'Tag and release on go-live',
    flowItem3: 'Release notes',
    nextWhen: 'Next',
    nextWhat: 'Coming up',
    nextDetail:
      'The queued entries, in the order they will be taken: a reworked group page first, then reworked settings, movie character avatars, a reworked add a movie page, and then movies followed onto streaming platforms, more year review cards, avatar frames, more to do without an account and a reworked sign-up.',
    nextHint:
      'Usage has been measured since 1.16.0: each entry is then judged on what it changes in the numbers.',
    nextItem1: 'Group page',
    nextItem2: 'Reworked settings',
    nextItem3: 'Movie character avatars',
    nextItem4: 'Movie adding and filtered draw',
    nextItem5: 'Streaming arrival alert',
    nextItem6: 'Letterboxd Top 500',
    nextItem7: 'Open a movie on its platform',
    nextItem8: 'Three more year review cards',
    nextItem9: 'Avatar frames',
    nextItem10: 'More without an account',
    nextItem11: 'Reworked sign-up and onboarding',
    v2When: 'No date announced',
    v2What: 'V2',
    v2Detail:
      'A native mobile application, fully integrated with the platform. The coursework prototype was archived rather than patched up.',
    v2Hint:
      'No date announced: it will be decided by how the web version gets used, not by a calendar.',
    v2Item1: 'Native application',
    v2Item2: 'System notifications',
    v2Item3: 'Full journey outside the browser',
  },
  ui: {
    title: 'Split by purpose, not by file type',
    lead: '{{features}} domains whose dependencies on each other are declared in a table, a shared core that knows none of them, and an application layer on top that assembles the pages. Checked mechanically: the core is a leaf of the graph, an edge missing from the table or a cycle fails the build.',
    design: 'Design',
    designValue:
      'Closed tokens: no literal value allowed in CSS, and every hover state confined to devices that have one.',
    designHint:
      'A token is a single CSS variable standing for a colour, a spacing step or a text size. A hover left unguarded stays stuck after a tap on mobile, hence the condition.',
    data: 'Server data',
    dataValue:
      'A client cache holds the API responses. A write invalidates the affected views instead of reloading the page.',
    dataHint:
      'TanStack Query stores each response under a key, serves the cache while it refreshes in the background, and exposes loading and error states to the component.',
    loading: 'Loaded on demand',
    loadingValue:
      '{{routes}} screens downloaded only when you go there, and dependencies kept apart from the application code.',
    loadingHint:
      'The first screen does not carry the rest of the application, and the dependency bundles stay in the browser cache from one version to the next.',
    offline: 'Offline',
    offlineValue:
      'Installable, shell and showcase cached; the last movie night opened stays readable and its votes wait for the network.',
    offlineHint:
      'The service worker keeps the app shell and the catalogue showcase for a fast start; the last movie night opened is kept on the device, and a vote cast offline is sent by itself once the connection is back.',
    languages: 'Languages',
    languagesValue: 'French and English, switched without reloading.',
    languagesHint:
      'Texts come from one dictionary per language, type-checked at compile time against the French keys.',
    a11y: 'Accessibility',
    a11yValue: 'Automated audit on {{views}} views on every test run.',
    a11yHint:
      'axe-core replays the WCAG rules on the rendering of each view during the test suite.',
  },
  server: {
    title: 'The domain knows neither the database nor the web',
    lead: 'Four layers, one rule: everything points inwards. Checked on every CI run, not merely written down.',
    caption:
      '{{ports}} ports, {{repositories}} repositories implemented twice: in memory and on MongoDB.',
    noteLead: 'What holds the boundary',
    requestHeading: 'The path of a request',
    requestNote:
      'The same {{useCases}} use cases serve the unit tests and production: what changes is the implementation plugged in behind the ports.',
    rules: 'Enforced partitions',
    rulesValue:
      'The domain may import only System and itself. The application knows nothing of MongoDB, the web framework or the infrastructure. A controller never touches persistence.',
    rulesHint:
      'These are not guidelines: the checker reads the using directives of every file, also spots the web types the SDK imports without any written using, and fails the build on the first breach.',
    versioning: 'The version in one place',
    versioningValue:
      'The /api/v1 prefix is a single constant, never retyped into a route. The exported contract and the front-end types inherit it.',
    versioningHint:
      'A route writing its own prefix could drift from the contract with nothing to signal it.',
    health: 'Two health probes',
    healthValue:
      '/health answers straight away that a process is alive. /health/ready queries the database and returns 503 when it does not answer, with the measured duration and the deployed release.',
    healthHint: 'The host can then tell an instance that is starting from one that cannot serve.',
  },
  contract: {
    title: 'The boundary is a file, not a convention',
    lead: 'The OpenAPI contract is exported from the server on every build and describes the JSON it really writes. The front end takes from it the list of routes it may call, keeps its own response types, and a type-level test checks that none of them reads a field the contract does not describe.',
    export: 'Contract export',
    exportValue:
      'The server serialises its OpenAPI from the controllers, with the rules it applies: a property that is never null is required, an error has the shape of the envelope actually returned, a string with a closed set of values becomes an enumeration.',
    exportHint:
      'The openapi:sync script boots the application, writes the contract to artifacts/openapi-v1.json, then regenerates the front-end types: both files change in the same commit as the server.',
    types: 'Front-end types confronted',
    typesValue:
      'The front end keeps its own response types, written for its own use. A test confronts them with the contract and refuses to compile if one of them reads a field the server does not expose.',
    typesHint:
      'openapi-typescript produces openapiSchema.ts. The application code only takes the list of routes from it; the simulated responses of the tests take their type from it, so a field renamed on the server breaks their compilation.',
    drift: 'Drift detection',
    driftValue:
      'CI regenerates the types and fails if the committed file no longer matches the exported contract.',
    driftHint:
      'openapi:types:check compares fresh output against the committed file. A second script, run before every push and in CI, compares the contract of the last published version with the one of the commit and refuses a route or a property that disappeared: the previous front end keeps running in browsers for a few days.',
    note: 'Two safety nets with different reach. The first is complete: every route the front end calls must be among the {{routes}} paths of the contract, otherwise the build fails. The second goes deeper but covers less: it confronts, field by field, the {{checked}} types the front end writes itself, responses and request bodies, with a contract that describes {{total}} responses; the others the front end reads without naming them, or does not read at all, such as the health probes. In the other direction, the front-end addresses the server writes into an email or a notification come from a single table, which a front-end test compares with its own.',
  },
  data: {
    title: 'Nine collections at the core, and all-or-nothing writes',
    lead: 'Integrity does not come from the engine: it comes from the unique indexes declared at start-up and the transactions opened for any write touching several documents.',
    modelCaption:
      'The lines are the identifiers that link documents. Users and Events are outlined because everything else hangs off them: every other document carries one or the other.',
    caption:
      'Deleting an account touches twelve collections inside a single transaction, two of them anonymised rather than emptied: no intermediate state is ever observable. The sessions of the account are revoked right after.',
    atomicity: 'Atomicity',
    atomicityValue: 'Every grouped write goes through a unit of work, and cannot stop halfway.',
    atomicityHint:
      'A transaction groups several writes together: either all of them land, or none of them do. Created events and participations stay, minus the identity, so the other participants keep their data.',
    uniqueness: 'Uniqueness',
    uniquenessValue:
      '{{unique}} unique indexes refuse duplicates inside the engine: one email, one handle, one event link, one vote per participant and per film.',
    uniquenessHint:
      'A document engine knows nothing of foreign keys: these indexes are what stops two accounts sharing an email or a participant voting twice.',
    expiry: 'Automatic expiry',
    expiryValue:
      '{{ttl}} expiring indexes do the cleaning inside the engine: sessions, password tokens, notifications, deduplication markers, rate-limit counters, movie night presence, catalogue and poster caches, the donation log.',
    expiryHint:
      'No background job runs for this: the engine purges on its own, and the server keeps no timer.',
    inventory: 'Index inventory',
    inventoryValue:
      'A test compares the {{indexes}} indexes actually created against an expected list: name, uniqueness and expiry. Adding one without declaring it breaks the build.',
    inventoryHint:
      'Three guarantees rest on these indexes alone: session expiry, password reset token expiry and rate limiting counter expiry.',
    migrations: 'Migrations',
    migrationsValue:
      'Dated, idempotent, applied once at startup then recorded. {{migrations}} in production.',
    migrationsHint:
      'Idempotent means a second run no longer changes anything the first one produced. A migration is retired once no restorable backup predates it, otherwise a restore would bring back data it no longer fixes.',
    isolation: 'Isolation',
    isolationValue:
      'Dev and prod databases are separate, with a refusal to start if an environment targets the wrong one.',
    isolationHint:
      'The guard compares the database name against the environment and refuses to start if they are mixed.',
    posters: 'Posters',
    postersValue:
      'Fetched once then served from the server. Every view pushes their expiry back; with no access for {{days}} days they leave the cache.',
    postersHint:
      'Images are copied server-side, so a URL change at the provider no longer breaks the display.',
  },
  tests: {
    title: '{{tests}} automated tests, and coverage that blocks',
    lead: 'Three families, from the fastest to the slowest: the domain with no dependencies, the server against a real database, the product inside a browser. Each answers a question the others do not ask.',
    caption:
      'Blocking coverage on the front end: {{lines}}% of lines, {{functions}}% of functions, {{branches}}% of branches. On the server too: {{apiLines}}% of lines on the unit suite, and {{mongoLines}}% on the Mongo adapters alone, which only the suite wired to a real database ever runs.',
    unit: 'Unit tests',
    unitValue: '{{count}} cases, no database or network, on in-memory doubles.',
    unitHint:
      'They cover the domain, the use cases and interface components isolated from their dependencies.',
    integration: 'Integration tests',
    integrationValue: '{{count}} cases replayed against a real MongoDB, transactions included.',
    integrationHint:
      'It is the only path that actually exercises the Mongo adapters and the transactions; CI runs it right after the server unit tests, and the in-memory database never stands in for the real one there.',
    e2e: 'End to end tests',
    e2eValue:
      '{{count}} Playwright cases driving Chromium against the built front end and the running server.',
    e2eHint:
      'The server talks to a real MongoDB replica set there, as in production, and only third parties are stubbed: the journey is real, the environment stays deterministic.',
    howHeading: 'How they are written',
    doubles: 'In-memory doubles',
    doublesValue:
      '{{repositories}} repositories implemented twice: on MongoDB for production, in memory for the unit tests.',
    doublesHint:
      'This is not a mocking library: they are real implementations, held to the same interfaces.',
    harness: 'A real server under test',
    harnessValue:
      'The integration suite boots the whole application in memory and calls it over HTTP, against a MongoDB container.',
    harnessHint:
      'WebApplicationFactory brings up the real ASP.NET Core pipeline; only the database and third parties are substituted.',
    replica: 'MongoDB as a replica set',
    replicaValue:
      'The test container is created on the fly as a replica set, otherwise transactions could not be tested at all.',
    replicaHint:
      'Each test class gets its own throwaway database: tests never tread on each other. A single script starts this replica set, on the workstation, in CI and to verify the backups.',
    stubs: 'Stubbed third parties',
    stubsValue:
      'TMDB and Letterboxd are replaced by stubs that two environment variables switch on.',
    stubsHint:
      'Without them the suite would depend on the availability and quotas of two external sites. Email delivery and GitHub issues, for their part, fall back on their own default when no key is configured.',
    first: 'The test before the code',
    firstValue:
      'Feature or fix alike: the test describing the expected behaviour is written and fails before the implementation exists.',
    firstHint:
      'On a bug the test has to reproduce the symptom before the fix, otherwise nothing proves the cause was addressed.',
    network: 'Simulated network on the front end',
    networkValue:
      '{{files}} test files bring up a simulated HTTP server and answer the real requests the screens make, never reaching the network.',
    networkHint:
      'Components call the API as they normally would: the network layer is intercepted, not the application code. The simulated responses of new tests are typed on the API contract.',
  },
  ci: {
    title: '{{jobs}} checks before production',
    lead: 'Two pipelines. The checks run on every commit of master and of every pull request; the deployment is started on demand, staging first, and only leaves when all of them are green on that commit.',
    caption:
      'At the top, on a pull request, the scope filter decides which columns run; on master, all of them run, and gitleaks as well as lint workflows always bypass it. sonar only waits for the front-end suite: it builds and tests the server itself. At the bottom, the deployment pipeline requires a green CI on the commit, refuses to ship one half alone, and production reuses the image the staging serves. The final link checks that every target left, not merely that nothing failed.',
    pipelineHeading: 'What holds the pipeline together',
    trigger: 'Trigger',
    triggerValue:
      'Every push to master and every pull request towards master starts the pipeline. The code has no other long-lived branch: each delivery starts from a short branch, joins master the day it is ready and reaches production within the day, with its own version.',
    triggerHint:
      'A push only starts the pipeline on master: a short branch is only run through its pull request, dependency bot included, so the pipeline never runs twice on the same commit.',
    scope: 'Computed scope',
    scopeValue:
      'On a pull request, a first job compares the changed files and decides which branches of the graph run: a styling fix does not replay the server suite. On master, everything runs.',
    scopeHint:
      'The filter keeps pull requests short. On master it is lifted: a documentation commit pushed after a red one gave a pipeline green by vacuity, which the deployment would have accepted.',
    secrets: 'Secret scanning',
    secretsValue:
      'A scan looks for keys and tokens in the working tree on every run, with no scope filter. A match turns the pipeline red, hence forbids any deployment.',
    secretsHint:
      'The same script runs on the workstation in the full verification; the platform also refuses a push carrying a recognised key.',
    image: 'Tagged image',
    imageValue:
      'The server ships as a container image, tagged with the commit fingerprint and pushed to the registry by the staging deployment; production reuses that image as is, scanned again but never rebuilt.',
    imageHint:
      'Deployment points at a precise image rather than a moving tag: rolling back means pointing at the previous one.',
    guard: 'Deployment guard',
    guardValue:
      'A first check refuses to ship one half alone when the other has changed since the served release. A final job compares what was requested against the result of each deployment and fails if a target did not leave, on the staging as in production.',
    guardHint:
      'Both exist because it happened: skipped jobs left the pipeline green while production was half up to date, a skipped job not being a failed one, and a front end shipped alone served cards without year or rating for a morning, on a server left behind.',
    caches: 'A cached pipeline',
    cachesValue:
      'npm and NuGet dependencies, Turbo tasks and the Sonar analysis cache are kept from one run to the next. The image build and the vulnerability database never touch them.',
    cachesHint:
      'A cache the jobs running the dependencies’ code can write would blind the scan that reads it. Every job also carries a time limit, so a stuck step cannot hold the pipeline indefinitely.',
    otherPipelines: 'Four other pipelines, outside the main graph',
    rollback: 'rollback',
    rollbackHint:
      'Triggered on demand, one pipeline for the server and one for the front end: the previous revision or published version takes the traffic back, without rebuilding anything.',
    terraform: 'infrastructure',
    terraformHint:
      'Plans an infrastructure change on its pull request. On master, two read-only plans precede the apply, which a reviewer must approve, and only when a resource changes. Every Monday the same plan is replayed and turns red if the infrastructure moved outside the repository.',
    backup: 'backup',
    backupHint:
      'Every night, a dump of the database goes to a private bucket, read back and restored on the runner before it is kept; thirty days of retention, 400 for a monthly copy, and an alert when no archive has arrived for 36 hours, because a scheduled pipeline the platform silently disables never fails.',
    securityScan: 'security scan',
    securityScanHint:
      'Every Monday, independent of pushes, to catch vulnerabilities published after the fact: the dependency lockfiles, the base image production runs and the Terraform description.',
  },
  production: {
    title: 'What protects production',
    lead: 'Every guard rail is tied to a precise mechanism rather than to an intention.',
    passwords: 'Passwords',
    passwordsValue:
      'Never stored, only their salted fingerprint from an iterated derivation. A format that has aged out is re-encoded on the next sign-in.',
    passwordsHint:
      'The salt makes two identical passwords indistinguishable in the database, and the iterations make brute force expensive.',
    dependencies: 'Dependencies',
    dependenciesValue:
      'npm and NuGet audits on every push: a high or critical vulnerability stops the pipeline. The image is scanned before publishing, then every week on the base layers production runs; updates are automated.',
    dependenciesHint:
      'A CVE is a publicly identified vulnerability; the image is scanned before it is published.',
    browser: 'Browser',
    browserValue: 'Content security policy, protection headers, declared origins.',
    browserHint:
      'The content security policy lists the allowed origins and blocks everything else.',
    sessions: 'Sessions',
    sessionsValue: 'Signing keys persisted in the database, so a deployment signs nobody out.',
    sessionsHint:
      'Without persisted keys, every deployment would change the cookie signature and sign everyone out.',
    abuse: 'Abuse',
    abuseValue: '{{policies}} rate-limiting policies, one per family of sensitive routes.',
    abuseHint:
      'Rate limiting caps the number of calls per address on the sign-in and write routes.',
    startup: 'Startup',
    startupValue:
      'Outside development, the server refuses to start without a list of allowed origins and a database address.',
    startupHint:
      'A visible failure at startup beats a service accepting any origin, or running with no persistence.',
    gdpr: 'GDPR',
    gdprValue: 'Self-service account export and deletion, consent before any third-party script.',
    gdprHint:
      'Export and deletion are triggered from the account page, with no written request needed.',
    traces: 'Traces',
    tracesValue:
      'Structured logs and a request identifier, carried through to the logs and returned in every error response.',
    tracesHint:
      'A user reporting an error unknowingly carries the key that finds its exact trace on the server.',
    audit: 'Audit log',
    auditValue:
      'Every read of a secret, of a backup archive or of the infrastructure state is recorded, with its author, in a separate log kept for 400 days.',
    auditHint:
      'Ordinary logs live thirty days: who had read which secret became unreadable after a month. This log has a bucket of its own, in europe-west1, fed by a routing described in code.',
  },
  method: {
    title: 'Assisted execution, decisions that are not',
    lead: 'This project is developed with an AI assistant. The principle: I delegate execution and keep the decisions, with one exception, a daily maintenance pass with a closed, written scope; and I make verification automatic rather than declarative.',
    productCaption:
      'Brainstorming feeds the backlog, the roadmap prioritises it. Every step is a conversation with a frontier model that has read the repository documentation and code before answering.',
    featureCaption:
      'The functional write-up pins down the edge cases, each one becomes a test before the code, and no line is pushed before I have tested the feature myself. What production reveals then feeds back into the product backlog.',
    bugCaption:
      'The test comes before the fix. Without it, nothing proves the cause was addressed.',
    toolingCaption:
      'The {{count}} procedures are recalled by name: the assistant reloads the steps instead of me describing them again. The {{project}} marked with the clapperboard are written in this repository, under .claude/skills; the other {{external}}, with the Anthropic logo, are public extensions installed on my machine and are not in the repository.',
    mcpNoteLead: 'The connected tools:',
    mcpNote:
      '{{tools}} connectors give the assistant a direct reading of the real state, rather than whatever I tell it. They exist to observe: none decides, and none bypasses the four approval points or the check pipeline.',
    reliabilityKicker: 'Reliability',
    reliabilityTitle: 'Executable rules',
    reliabilityText: 'A rule no script enforces ends up being bypassed, whoever wrote the line.',
    reliabilityHint: 'An untooled convention depends on vigilance; a script does not.',
    memoryKicker: 'Memory',
    memoryTitle: 'Pitfalls are versioned',
    memoryText:
      'Every pitfall diagnosed once is written down and reloaded. The same problem is not diagnosed twice.',
    memoryHint:
      'Pitfalls are written into versioned files that the assistant reloads at every session.',
    controlKicker: 'Control',
    controlTitle: 'Four approval points',
    controlText:
      'Scoping, functional write-up, mockup, local acceptance. A feature passes none of these steps without my approval, and my approval at acceptance is the go-ahead for production.',
    controlHint:
      'Four moments where the machine halts and waits for a human decision before carrying on.',
    arbitrationKicker: 'Arbitration',
    arbitrationTitle: 'The pipeline, not trust',
    arbitrationText:
      '{{jobs}} automated jobs separate a line of code from production, whatever its origin.',
    arbitrationHint:
      'The same mandatory path applies to a hand-written line and to a generated one.',
    autonomyTitle: 'What ships without me',
    autonomyText:
      'A maintenance pass scheduled every day (/auto-maintenance) fixes published vulnerabilities, merges minor dependency updates and small fixes proven by a test, deploys to staging then production, and rolls back on its own if production degrades.',
    autonomyHint:
      'Everything else waits for me: a major upgrade, a product decision, authentication, infrastructure, the API contract, a data migration or deletion. An open issue labelled maintenance-freeze stops it at once.',
  },
  choices: {
    title: 'What was arbitrated, and what was inherited',
    lead: 'Some of these decisions were made against a named alternative. Others come from the history of the project and are kept knowingly.',
    runtime: '.NET 10 on the server',
    runtimeValue:
      'The server ran on Node and Express until March 2026, then was rewritten in ASP.NET Core against an identical contract. Compile-time typing, native dependency injection, xUnit.',
    runtimeHint:
      'Routes and payloads did not change: in the migration commit, the only lines touched on the front end are reformatting, not a single call.',
    runtimeTrade: 'A full server rewrite, three weeks after the first commit.',
    hexagonal: 'Hexagonal, in a single .NET project',
    hexagonalValue:
      'Domain, Application, Infrastructure and Controllers are four folders of one project, not four projects referencing each other. The direction of dependencies is therefore not held by the compiler but by checks that fail the build.',
    hexagonalHint:
      'The architecture check reads the usings of every file, including those the web SDK imports without them being written, and refuses an inner layer that looks outwards; an architecture test in the .NET suite checks the same rule on the compiled types.',
    hexagonalTrade:
      'One project per layer would have handed the rule to the compiler, at the cost of four project files and their references for a single deployable: the check lives in the pipeline rather than in the shape of the solution.',
    database: 'MongoDB rather than PostgreSQL',
    databaseValue:
      'An event document is read as a whole and its shape changes at every milestone. A document engine avoids one schema migration per feature.',
    databaseHint:
      'Multi-document transactions remain available: the cluster runs as a replica set, which is what makes them possible.',
    databaseTrade:
      'Referential integrity is carried by the code and by unique indexes, not by the engine.',
    persistence: 'MongoDB driver rather than an ORM',
    persistenceValue:
      'The Node API went through Mongoose; the .NET version talks to the driver directly. Every collection has its own document class with explicit field names, and the conversion to the domain is written by hand.',
    persistenceHint:
      'A document ORM reintroduces a schema where the engine imposes none, and hides the query actually sent.',
    auth: 'Session cookie rather than JWT',
    authValue:
      'The browser receives a signed cookie, marked HttpOnly and SameSite, never a token to store somewhere. The signing keys live in the database.',
    authHint:
      'A token held in memory or local storage can be read from JavaScript; an HttpOnly cookie cannot, which removes one target for session theft.',
    authTrade:
      'The server has to answer under the same parent domain as the front end, and every call carries the cookie.',
    front: 'React and Vite rather than Next.js',
    frontValue:
      'A fully client-side application shipped as static files: no rendering server to operate, scale or pay for.',
    frontHint:
      'Server rendering would have added infrastructure to maintain for a narrow set of public pages: the home page, the film showcases, profiles, this dossier and the legal pages.',
    frontTrade:
      'Nine public pages are pre-rendered at build time, full HTML and metadata included; the home page and the profiles, dynamic, are still indexed through metadata and a sitemap, and the server itself renders the share preview of a movie night, a recap or a film.',
    styling: 'CSS modules rather than Tailwind',
    stylingValue:
      'CSS modules and in-house tokens: spacing, sizes, colours and depths form a closed scale that the checker refuses to see bypassed.',
    stylingHint:
      'The check fails on a hard-coded value, a bare z-index or an off-scale breakpoint. It runs before every push and in continuous integration.',
    hosting: 'Cloud Run rather than Kubernetes',
    hostingValue:
      'One container, scaling down to zero, billing per request. No operating system to keep patched.',
    hostingHint:
      'Kubernetes meant disproportionate tooling for a single service; a virtual machine meant an OS to patch.',
    hostingTrade:
      'No in-memory state is reliable and no background work can live in the process. Reminders are triggered from outside, and the live feed of a movie night reads the database again rather than passing from one instance to another.',
    oneCloud: 'One cloud provider, since September 2026',
    oneCloudValue:
      'The front end was born on AWS before the server moved to Google Cloud; it joined it there on Firebase Hosting. One console, one permission model, one invoice.',
    oneCloudHint:
      'Cloud Storage and Cloud CDN, the direct equivalent of S3 and CloudFront, were ruled out: their forwarding rule costs close to twenty dollars a month before the first byte is served. Firebase Hosting serves the files, the headers and the rewrite of every path to the app within the free tier.',
    oneCloudTrade:
      'A hosting less programmable than a CDN: with no function in front of the site, an unknown path gets the app page with a 200 status rather than a 404 error, and the share preview of a movie night, a recap or a film has to be relayed to the server.',
    mono: 'A pnpm and Turbo monorepo',
    monoValue:
      'One repository, one delivery chain, one version tag for both applications. The API contract and the client that consumes it change in the same commit, so a break fails to compile instead of surfacing in production.',
    monoHint: 'Turbo caches tasks by dependency graph: only what changed is rebuilt.',
    tradeLabel: 'The cost',
  },
  feature: {
    title: 'One feature, end to end',
    lead: 'The Letterboxd sync crosses every layer: a browser, a third-party service with no public API, a catalogue match, a write. And one case where the machine refuses to decide on its own.',
    caption:
      'A single write path, and an arbitration handed back to the user whenever the match is not certain.',
    trigger: 'Trigger',
    triggerValue:
      'Automatic on application start, with a server cap of once every 24 hours. A sync asked for explicitly, when connecting the account or through the button, goes past that cap.',
    triggerHint:
      'The cap governs the automatic trigger, not a deliberate action by the user; repeated calls are bounded by the rate limit on the route.',
    read: 'Reading',
    readValue:
      'Letterboxd publishes no API. The public watchlist is walked page by page, and an incomplete read cancels the whole sync.',
    readHint:
      'If one page is missing, applying the result would empty the user list: the code would rather write nothing.',
    match: 'Matching',
    matchValue:
      'Each title is searched in TMDB with a one-year tolerance, then compared against both the original and the translated title of the candidate, accents and case stripped.',
    matchHint:
      'Up to five candidates are considered; the match is kept only if exactly one title is identical after normalisation.',
    align: 'Alignment',
    alignValue:
      'The sync aligns both lists: it adds the films that are missing and removes those that left Letterboxd. Replaying it creates no duplicate, the unique index and the stored slug settle it.',
    alignHint:
      'The slug is kept on the watchlist item: it is what lets the next sync compute a difference instead of re-importing everything.',
    human: 'Arbitration',
    humanValue:
      'An ambiguous title is handed back to the user with its candidates instead of being guessed. Nothing is written until they decide.',
    humanHint:
      'Two films sharing a title, or a title translated differently: the code knows that it does not know, and says so.',
    tested: 'Tests',
    testedValue:
      'The third-party client is replaced by a stub in end to end tests, otherwise the suite would depend on an external site staying up.',
    testedHint:
      'The stub exposed a real defect: the cache was not invalidated after a manual arbitration.',
  },
  infra: {
    title: 'Where it runs, and what is allowed to change it',
    lead: 'No deployment leaves from a workstation: it is started on demand, and the pipeline does the rest. One image per commit, secrets outside the repository, a staging every delivery goes through, a rollback in one run, and an infrastructure described in code that only a review changes.',
    caption:
      'The front end and the server live with the same provider, in europe-west1, joined by a single allowed origin; the staging is a second instance of the same frame, under staging.movie-picker.fr.',
    smoke: 'Deployment observed',
    smokeValue:
      'After every deployment the pipeline calls both health probes on the server, loads the front end on its public domain, and reads the served release in every answer. A silent service, or a release other than the expected one, fails the deployment.',
    smokeHint:
      'Finishing without an error does not prove a service answers, and a page that answers may be the old one; these calls prove both.',
    image: 'Image',
    imageValue:
      'One Docker image per commit, tagged with its Git fingerprint and pushed to a private registry.',
    imageHint:
      'The tag is the commit SHA: a production version always maps back to an exact line of code.',
    secrets: 'Secrets',
    secretsValue:
      '{{secrets}} keys and connection strings live in Secret Manager, injected at deploy time, never in an image nor in the repository.',
    secretsHint:
      'A missing origin fails the deployment; a missing optional secret is reported as a warning and disables the feature that depends on it.',
    rollback: 'Rollback',
    rollbackValue:
      'A manual run shifts all server traffic to the previous revision, already online: no rebuild, no redeployment. The front end has its own: the hosting keeps every published version, and a run serves the previous one again.',
    rollbackHint:
      'Revisions stay available at the host and old images in the registry, purged by its retention policy so that it does not grow forever. The rollback also checks the served release afterwards: a page that answers, the withdrawn version answers too.',
    scheduler: 'Periodic work',
    schedulerValue:
      'No background work lives in the process. An external scheduler calls the server every 30 minutes for the event reminders, every five hours to reload the home page catalogue, and once a day to spawn the next occurrence of recurring nights, remove the winning film from the participants’ to-watch list once the night is over, and remind those who have not yet rated the previous night’s film, on routes protected by a token.',
    schedulerHint:
      'The five jobs are described in Terraform with the rest of the production, and retry three times a call that hit a cold start or an error; a failed attempt raises an alert. The staging has none.',
    origins: 'Origins',
    originsValue:
      'The server only accepts declared origins. The deployment fails if the list is not set.',
    originsHint:
      'The list is a repository variable, checked before the deploy call, not a permissive default.',
    staging: 'Staging before production',
    stagingValue:
      'Every commit first goes to staging.movie-picker.fr, a second instance of the site and the server with its own database and its own sign-in clients. Production refuses to leave until the staging serves exactly that commit, and reuses the image the staging runs without rebuilding it.',
    stagingHint:
      'The staging is not indexed by search engines, has no backup and a single probe, on its server, and runs in the same project under identities of its own.',
    iac: 'Infrastructure described',
    iacValue:
      'Registry, secrets, services, sites, identities, federation, scheduled jobs, alerts and audit logs are described in Terraform, with a versioned and locked remote state. A change is planned on its pull request, and applied on master only after a reviewer agrees, when it changes a resource.',
    iacHint:
      'Production was imported, never recreated: the plan is empty as long as code and reality agree. Every Monday the same plan is replayed read-only and turns red if the infrastructure moved outside the repository: a drift shows up in a review rather than in an incident.',
    identities: 'Keyless identities',
    identitiesValue:
      'No service account key exists. The deployment and infrastructure pipelines exchange the GitHub token for one identity per environment, and each identity only holds the rights of the commands it runs, bound to the resource they touch wherever the host can bind them.',
    identitiesHint:
      'The server runs under an identity that can only read its secrets: compromised, it could neither redeploy itself nor read a key it does not use.',
    legacy: 'Former address',
    legacyValue:
      'The former address of the site, web.movie-picker.fr, lives on a second hosting site that only serves a leaving service worker and redirects everything else to www, requested page included.',
    legacyHint:
      'A redirect never updates a service worker already installed, the browser refusing to follow one for that file: visitors of the former address would have kept the old shell in cache. This last worker clears its caches, sends every open tab to the new address, then the installed application offers to be installed again.',
  },
  quality: {
    title: 'What is measured, and the threshold that fails the build',
    lead: 'A metric without a threshold is decoration. The first four stop a release; the last three tell you what happens once it is live.',
    blockingHeading: 'Blocking thresholds',
    informativeHeading: 'What is observed in production',
    coverage: 'Test coverage',
    coverageValue:
      '{{lines}} % of lines, {{functions}} % of functions, {{branches}} % of branches on the front end. On the server, {{apiLines}} % of lines on the unit suite and {{mongoLines}} % on the Mongo adapters alone. Below that, the suite fails.',
    coverageHint:
      'Thresholds were raised milestone after milestone; they never come back down, which is what makes them useful.',
    lighthouse: 'Lighthouse',
    lighthouseValue:
      '{{pages}} pages audited at every staging deployment, with minimums of {{perf}} for performance, {{a11y}} for accessibility, {{bp}} for best practices and {{seo}} for SEO; production only leaves once the staging served this commit, hence once this check let it through.',
    lighthouseHint:
      'Each page is measured five times and the median is kept, to smooth out the runner variance. No page has a floor of its own any more since the signed-out state of a protected route renders from the shell.',
    axe: 'Automated accessibility',
    axeValue:
      '{{views}} views run through axe-core during the test suite. A violation fails the test, not a report.',
    axeHint:
      'axe replays the WCAG rules on the real render of each view, including the error screen.',

    sonar: 'SonarCloud',
    sonarValue:
      'Analysis on every push, coverage ingested from CI. The pipeline waits for the quality gate verdict, then requires on the whole branch zero open issue, an A rating everywhere and no duplication.',
    sonarHint:
      'Both deployments depend on this job: a red gate stops the release, it does not merely annotate it.',
    monitoring: 'Cloud Monitoring',
    monitoringValue:
      'Four probes query the service from outside, from three continents, and twelve alert policies warn by e-mail: service, database or staging unreachable, server errors, degraded latency, failed scheduled pass, late backup, new account created, account blocked by rate limiting, profile photo or banner storage full.',
    monitoringHint:
      'The probes target /health, /health/ready and the front root, plus /health of the staging. Thresholds sit above the measured noise so that an alert stays credible, and an incident closes on its own after thirty minutes back to normal. Probes, policies, dashboard and their documentation are described in code.',
    sentry: 'Sentry',
    sentryValue: 'Browser and server errors, tied to the deployed version through the commit SHA.',
    sentryHint:
      'Always on in production with no personal data: this is service monitoring, not audience measurement.',
    posthog: 'PostHog',
    posthogValue:
      'Product events and Web Vitals measured on real visitors, only after explicit consent.',
    posthogHint:
      'Events emitted before the consent choice are lost, and that is the intended behaviour.',
    noteLead: 'The architecture check',
    note: 'is a home-made script of about {{lines}} lines, one module per family of rules, each rule with a case that must fail and one that must pass. Run before every push and in CI, it fails the build on six families of mistakes that common linters do not cover out of the box:',
    ruleComment: 'a comment outside a functional directive',
    ruleCommentHint:
      'Rejects // and /* */, except directives such as @ts-expect-error, eslint-disable or a shebang.',
    ruleLiteral: 'a literal value in CSS',
    ruleLiteralHint:
      'Rejects a spacing step or a colour hard-coded in a CSS module instead of the matching token.',
    ruleBreakpoint: 'a breakpoint off the scale',
    ruleBreakpointHint: 'Only a closed list of widths is allowed; any other value fails the build.',
    ruleImport: 'a forbidden import between layers',
    ruleImportHint:
      'Rejects an import from the shared core into a domain, a dependency between domains missing from their table, a domain reaching up to the page assembly, or the domain layer reaching the database and the web, implicit usings included.',
    ruleCycle: 'an import cycle',
    ruleCycleHint:
      'Rejects two modules that end up importing each other, directly, through a detour or through a lazy load.',
    ruleWriteSeq: 'a write that does not notify the movie night',
    ruleWriteSeqHint:
      'Rejects a use case that writes a film, a vote, a participant or a rating without moving the movie night counter forward: without it, neither the HTTP cache nor the live feed would see the change.',
  },
  diagram: {
    architectureTitle:
      'Browser, CDN, API on Cloud Run, MongoDB Atlas, services called by the server and services calling it',
    browser: 'Browser',
    browserPwa: 'installable PWA',
    browserWorker: 'Service Worker',
    assets: 'assets',
    cdn: 'Firebase Hosting',
    cdnBundle: 'static React bundle',
    cdnFallback: 'SPA fallback',
    api: '.NET 10 API',
    apiHost: 'Cloud Run, Docker image',
    apiEndpoints: '{{endpoints}} HTTP routes',
    database: 'MongoDB Atlas',
    databaseReplica: 'replica set',
    databaseTransactions: 'transactions',
    externalServices: 'CALLED BY THE API',
    outboundCalls: 'outbound calls',
    inboundCalls: 'THEY CALL THE API',
    layersTitle: 'The four API layers and the direction of dependencies',
    controllers: 'CONTROLLERS',
    controllersSub: '{{controllers}} controllers, validation, HTTP codes',
    infrastructure: 'INFRASTRUCTURE',
    infrastructureSub: 'Mongo, TMDB, Letterboxd, push, email',
    application: 'APPLICATION',
    applicationSub: '{{useCases}} use cases, {{ports}} ports',
    domainLayer: 'DOMAIN',
    domainLayerSub: 'entities, rules, no dependency',
    inwardLine1: 'Dependencies',
    inwardLine2: 'only ever point',
    inwardLine3: 'inwards.',
    inwardNote1: 'A forbidden import',
    inwardNote2: 'fails the CI.',
    contractTitle:
      'From server code to contract, from contract to front-end types, and the test that breaks CI',
    contractApi: '.NET API',
    contractApiSub: 'controllers and DTOs',
    contractFile: 'openapi-v1.json',
    contractFileSub: 'automatic export',
    contractTypes: 'Generated schema',
    contractTypesSub: 'openapiSchema.ts',
    contractTest: 'Contract test',
    contractTestSub1: 'do the front-end types',
    contractTestSub2: 'read a missing field?',
    contractFail: 'If so, CI fails',
    contractDrift: 'A check regenerates the types and fails if they have drifted.',
    testsPyramidTitle: 'Test pyramid: unit, integration, end to end',
    testsE2e: '{{count}} tests, {{files}} files',
    testsE2eLabel: 'END TO END',
    testsIntegration: '{{count}} tests, real MongoDB replica set',
    testsIntegrationLabel: 'INTEGRATION',
    testsUnit: '{{total}} tests: {{web}} front end, {{api}} server',
    testsUnitLabel: 'UNIT',
    ciTitle:
      'The checks run on every push, then the deployment pipeline started on demand, staging then production',
    ciZoneGates: 'ON EVERY PUSH AND PULL REQUEST',
    ciZoneDeploy: 'ON DEMAND, STAGING THEN PRODUCTION',
    ciTrigger: 'push / PR',
    ciChanges: 'changes',
    ciScopeApi: 'server touched',
    ciScopeWeb: 'front touched',
    ciScopeEither: 'one of the two',
    ciScopeInfra: 'Terraform touched',
    ciScopeAlways: 'unfiltered',
    ciGitleaks: 'gitleaks',
    ciLintWorkflows: 'lint workflows',
    ciLintApi: 'lint api',
    ciLintWeb: 'lint web',
    ciLintTerraform: 'lint terraform',
    ciAudit: 'audit deps',
    ciTestApi: 'test api',
    ciTestWeb: 'test web',
    ciE2e: 'e2e',
    ciSonar: 'sonar',
    ciSonarSub: 'quality gate',
    ciVerdict: 'green CI on the commit',
    ciManual: 'on demand',
    ciManualSub: 'staging, then prod',
    ciVerify: 'verify ci',
    ciVerifySub1: 'never one half alone',
    ciVerifySub2: 'prod: the staging',
    ciVerifySub3: 'already serves it',
    ciLighthouse: 'lighthouse',
    ciLighthouseSub: 'staging only',
    ciBuildFront: 'build front',
    ciBuildFrontSub: 'no cloud identity',
    ciDeployFront: 'deploy front',
    ciDeployFrontSub: 'release checked',
    ciDocker: 'API image',
    ciDockerSub1: 'pushed by staging',
    ciDockerSub2: 'reused by prod',
    ciDeployApi: 'deploy api',
    ciDeployApiSub: 'probes, then live',
    ciGuard1: 'deploy',
    ciGuard2: 'guard',
    ciGuardSub: 'targets shipped',
    featureFlowTitle: 'Four-phase development flow, from the need to deployment',
    featureFlowLabel: 'DEVELOPMENT FLOW',
    frontierModel: 'conversation with a frontier model',
    frontierModelSub: 'it reads the repo docs and code before answering',
    phaseSpec: 'specification',
    phaseBuild: 'implementation',
    phaseReview: 'review',
    phaseShip: 'shipping',
    skillStrategyWhen: 'before writing the tests',
    devNeed: 'roadmap feature',
    devScoping: 'functional scoping',
    devFunctionalSpec: 'functional write-up',
    devMockup: 'mockup if visual',
    devTestPlan: 'test plan',
    devTdd: 'development in TDD',
    devBrowserCheck: 'browser check',
    devLocalCheck: 'local acceptance',
    devReview: 'code review, security',
    devFixes: 'fixes',
    devRoadmap: 'roadmap updated',
    devPrePush: 'check:static on push',
    devPush: 'version, push to master',
    devCi: 'CI, {{jobs}} jobs',
    devMerge: 'staging the same day',
    devDeploy: 'production, tag, release',
    devSignals: 'monitoring',
    devSignalsSub: 'Sentry, PostHog',
    flowBrainstorm: 'brainstorming',
    flowBrainstormSub: 'feeds the backlog',
    flowRoadmap: 'roadmap',
    flowRoadmapSub: 'prioritisation',
    flowSignals: 'monitoring and field feedback',
    flowSignalsSub: 'Sentry, PostHog, GitHub Issues',
    flowLoopProduct: 'real signals feed the product backlog again',
    flowHandoff: 'a prioritised need then enters the development flow',
    productFlowTitle:
      'Product flow: production signals feed brainstorming, which feeds the roadmap',
    productFlowLabel: 'PRODUCT FLOW',
    flowNoteDev: 'The four boxed steps wait for my review and my approval before moving on.',
    toolingTitle: 'Named procedures and read-only connectors plugged into the assistant.',
    skillsLabel: 'TOOLED PROCEDURES, RECALLED BY NAME',
    skillFlowWhen: 'the whole flow, scope to push',
    skillCritiqueWhen: 'on the mockup',
    skillVerifyWhen: 'at every local acceptance',
    skillReviewWhen: 'after acceptance, before push',
    skillSimplifyWhen: 'after the code review',
    skillSecurityWhen: 'auth, permissions, new endpoint',
    skillDeployWhen: 'at production release',
    skillMaintenanceWhen: 'weekly pass',
    skillAutoMaintenanceWhen: 'daily, without my approval',
    mcpLabel: 'TOOLS CONNECTED TO THE ASSISTANT (MCP AND COMMAND LINE)',
    mcpAssistant: 'assistant',
    mcpGithub: 'PRs and CI',
    mcpGcp: 'logs',
    mcpSonar: 'quality',
    mcpSentry: 'errors',
    mcpPosthog: 'usage',
    mcpMongo: 'dev database',
    mcpResend: 'emails',
    frontGraphTitle: 'Front-end import graph: {{count}} domains all pointing at the shared core',
    frontGraphLabel: 'FRONT-END IMPORT GRAPH',
    stackLabel: 'TECHNICAL CORE',
    domainAuth: 'auth',
    domainEvents: 'movie nights',
    domainMovies: 'films',
    domainLibrary: 'library',
    domainNotifications: 'notifications',
    domainProfiles: 'profiles',
    domainLetterboxd: 'Letterboxd',
    domainPopcorn: 'mini-game',
    domainGroups: 'groups',
    sharedCore: 'shared/: {{components}} components, hooks, HTTP client',
    sharedCoreSub: 'knows no feature',
    frontGraphNote: 'The core is a leaf of the graph: no arrow leaves it. A cycle fails the CI.',
    unitOfWorkTitle:
      'Account deletion: twelve collections written inside one transaction, committed or rolled back together',
    unitOfWorkLabel: 'UNIT OF WORK',
    unitOfWorkEnvelope: 'IUnitOfWork.ExecuteAsync',
    unitOfWorkCollections: 'twelve collections touched',
    unitOfWorkCommit: 'commit',
    unitOfWorkCommitSub: 'all twelve writes',
    unitOfWorkRollback: 'rollback',
    unitOfWorkRollbackSub: 'none of the twelve',
    unitOfWorkNote:
      'A MongoDB transaction in production, an in-memory lock in unit tests: the same code on both sides.',
    bugFlowTitle: 'Handling a defect, from report to regression cover',
    bugFlowLabel: 'DEFECT FLOW',
    bugReproduce: 'reproduce',
    bugFailingTest: 'failing test',
    bugFailingTestSub: 'before any fix',
    bugFix: 'fix',
    bugGreen: 'test green',
    bugNote: 'note',
    bugNoteSub: 'in the repo',
    dataModelTitle:
      'Data model: the core collections and the unique indexes that hold them together',
    collectionUsers: 'users',
    collectionUsersField1: 'unique email',
    collectionUsersField2: 'unique handle',
    collectionUsersField3: 'OAuth identities',
    collectionWatchlist: 'watchlist',
    collectionWatchlistField1: 'user + film + type',
    collectionWatchlistField2: 'unique',
    collectionFollows: 'follows',
    collectionFollowsField1: 'follower + followee',
    collectionFollowsField2: 'unique',
    collectionNotifications: 'user_notifications',
    collectionNotificationsField1: 'user + date',
    collectionNotificationsField2: 'expires after 90 days',
    collectionParticipants: 'participants',
    collectionParticipantsField1: 'event + user',
    collectionParticipantsField2: 'unique nickname',
    collectionEvents: 'events',
    collectionEventsField1: 'unique slug',
    collectionEventsField2: 'event settings',
    collectionMovies: 'movies',
    collectionMoviesField1: 'event + TMDB film',
    collectionMoviesField2: 'unique',
    collectionVotes: 'votes',
    collectionVotesField1: 'event + film + voter',
    collectionVotesField2: 'one vote each',
    collectionSeenMarks: 'seen_marks',
    collectionSeenMarksField1: 'event + film + voter',
    collectionSeenMarksField2: 'one mark each',
    dataModelNote:
      '{{collections}} collections in total, {{indexes}} indexes declared at start-up, {{ttl}} of which expire automatically.',
    letterboxdTitle:
      'Letterboxd sync: from the click to the write, with the hand-back to the user when a title is ambiguous',
    lbxLanebrowser: 'browser',
    lbxLaneapi: 'server',
    lbxLaneoutside: 'outside',
    lbxLanestore: 'database',
    lbxOpen: 'app opens',
    lbxOpenSub: 'once per session',
    lbxGuard: 'cap',
    lbxGuardSub: '1 per 24 h, auto',
    lbxScrape: 'public read',
    lbxScrapeSub: 'no API, {{rows}} max',
    lbxMatch: 'matching',
    lbxMatchSub: 'TMDB, year ± 1',
    lbxDiff: 'difference',
    lbxDiffSub: 'additions and removals',
    lbxWrite: 'write',
    lbxWriteSub: 'never a duplicate',
    lbxAmbiguous: 'arbitration',
    lbxAmbiguousSub: 'the user decides',
    lbxNote:
      'An incomplete read cancels the whole sync: better to write nothing than to empty a list.',
    infraTitle:
      'Infrastructure: the front end and the server on Google Cloud, the database managed apart',
    infraZoneGcp: 'Google Cloud, europe-west1',
    infraMonitoring: 'Cloud Monitoring',
    infraMonitoringSub: 'front + API probes',
    infraMonitoringDetail: 'twelve alert policies',
    infraHosting: 'Firebase Hosting',
    infraHostingSub: 'www.movie-picker.fr',
    infraHostingDetail: 'managed TLS, headers',
    infraSecrets: 'Secret Manager',
    infraSecretsSub: 'keys and connections',
    infraSecretsDetail: 'injected at deploy time',
    infraRun: 'Cloud Run',
    infraRunSub: 'container, scales to zero',
    infraRunDetail: 'origins checked',
    infraRegistry: 'Artifact Registry',
    infraRegistrySub: 'one image per commit',
    infraRegistryDetail: 'tagged by SHA, purged',
    infraScheduler: 'Cloud Scheduler',
    infraSchedulerSub: 'five scheduled passes',
    infraSchedulerDetail: 'OIDC token, 3 attempts',
    infraAtlas: 'MongoDB Atlas',
    infraAtlasSub: 'managed replica set',
    infraAtlasDetail: 'transactions available',
    infraSentry: 'Sentry',
    infraSentrySub: 'front and server errors',
    infraSentryDetail: 'European region',
    infraGap:
      'The whole frame is described in Terraform, identities, alerts and audit logs included; a change goes through a review.',
    infraNote: 'The dotted line is not a network path: the browser calls the server directly.',
    infraNoteOrigin: 'The front end origin is the only one the server accepts.',
    requestPathTitle:
      'The path of a request through the four layers, and the direction of the dependencies',
    requestPathLabel: 'POST /api/v1/events/{slug}/movies',
    requestLayerEdge: 'entry',
    requestLayerControllers: 'Controllers',
    requestLayerApplication: 'Application',
    requestLayerDomain: 'Domain',
    requestLayerInfrastructure: 'Infrastructure',
    requestMiddleware: 'HTTP pipeline',
    requestMiddleware1: 'allowed origin',
    requestMiddleware2: 'session and identity',
    requestMiddleware3: 'rate limiting',
    requestController: 'controller',
    requestController1: 'route to use case',
    requestController2: 'validates the shape',
    requestController3: 'no business rule',
    requestHandler: 'use case',
    requestHandler1: 'orchestrates it',
    requestHandler2: 'opens a transaction',
    requestHandler3: 'ports only',
    requestDomain: 'business rules',
    requestDomain1: 'entities and rules',
    requestDomain2: 'zero dependency',
    requestDomain3: 'testable standalone',
    requestRepository: 'adapter',
    requestRepository1: 'implements a port',
    requestRepository2: 'talks to MongoDB',
    requestRepository3: 'doubled in memory',
    requestPorts: 'the ports',
    requestPortsSub:
      '{{ports}} interfaces in Application, {{useCases}} use cases that see nothing else.',
    requestPathNote:
      'An arrow never points outward: the architecture check fails the build when one does.',
  },
};
