import type { DeepStringify } from './deepStringify';

export const techFr = {
  seoTitle: 'Dossier technique',
  seoDescription:
    'Comment Movie Picker est construit : technologies, architecture, points techniques, sécurité, exploitation et choix techniques.',
  ogImageAlt: 'Dossier technique de Movie Picker',
  hero: {
    eyebrow: 'Dossier technique',
    title: 'Comment Movie Picker est construit',
    lead: 'Application web de soirées cinéma entre amis : proposition de films, vote, tirage au sort. En production depuis mai 2026. Conception, développement et exploitation : Adrien Morand, développeur backend .NET.',
    linkedin: 'LinkedIn',
    linkedinAria: 'Profil LinkedIn d’Adrien Morand (nouvel onglet)',
    source: 'Code source',
    sourceAria: 'Code source sur GitHub (nouvel onglet)',
    tryApp: 'Essayer l’application',
    metricsLabel: 'Chiffres du projet',
    metricTests: 'tests automatisés',
    metricEndpoints: 'routes HTTP',
    metricReleases: 'versions publiées',
    metricSonar: 'problème SonarCloud',
    captureAlt:
      'Page d’une soirée dans Movie Picker : films proposés avec leurs votes et leurs plateformes de streaming.',
    captureCaption: 'Page d’une soirée : films proposés, votes, plateformes de streaming, score.',
    stamp: 'Contenu relu le {{update}}. Chiffres relevés dans le dépôt au build du {{build}}.',
  },
  technologies: {
    title: 'Technologies',
    server: 'Serveur',
    serverValue: 'C#, .NET {{dotnet}}, ASP.NET Core, architecture hexagonale',
    data: 'Données',
    dataValue:
      'MongoDB Atlas en replica set, transactions multi-documents, {{indexes}} index dont {{ttl}} à expiration',
    front: 'Front',
    frontValue:
      'React {{react}}, TypeScript {{typescript}}, Vite {{vite}}, React Router, TanStack Query, PWA',
    tests: 'Tests',
    testsValue: 'xUnit, Moq, Stryker.NET, Vitest, Testing Library, MSW, Playwright',
    infrastructure: 'Infrastructure',
    infrastructureValue:
      'Google Cloud (Cloud Run, Firebase Hosting, Secret Manager, Cloud Scheduler), Docker, Terraform',
    delivery: 'CI/CD et qualité',
    deliveryValue: 'GitHub Actions, SonarCloud, Lighthouse, Trivy, Gitleaks',
    operations: 'Exploitation',
    operationsValue: 'Sentry, Cloud Monitoring, PostHog',
  },
  architecture: {
    title: 'Architecture',
    lead: 'Front statique servi par CDN, API conteneurisée sans état en mémoire, sessions et données dans une base managée. Le front n’appelle que /api/v1, décrit par un contrat OpenAPI vérifié en CI.',
    diagramLabel:
      'Le navigateur charge le front depuis Firebase Hosting et appelle l’API sur /api/v1. Cloud Scheduler appelle l’API avec un jeton OIDC. L’API lit et écrit dans MongoDB Atlas et appelle les services externes.',
    browser: 'Navigateur',
    browserDetail: 'PWA React {{react}}, service worker',
    hosting: 'Firebase Hosting',
    hostingDetail: 'front statique, prérendu',
    scheduler: 'Cloud Scheduler',
    schedulerDetail: 'rappels, soirées récurrentes',
    api: 'API .NET {{dotnet}}',
    apiDetail: 'Cloud Run, image Docker',
    apiRoutes: '{{count}} routes HTTP',
    database: 'MongoDB Atlas',
    databaseDetail: 'replica set, transactions',
    databaseCollections: '{{count}} collections',
    services: 'Services externes',
    servicesDetail: 'TMDB, Letterboxd, OAuth, Web Push, Resend',
    assets: 'assets',
    apiCalls: '/api/v1',
    oidc: 'jeton OIDC',
  },
  points: {
    title: 'Points techniques',
    problem: 'Problème',
    solution: 'Solution',
    check: 'Vérification',
    principle: 'Principe',
    guards: 'Garde-fous',
    rollback: 'Retour arrière',
    control: 'Contrôle',
    codeLabel: 'Code : {{title}}',
    concurrency: {
      title: 'Écritures concurrentes sous plafond',
      problem:
        'Un plafond (participants, votes, propositions) vérifié par une lecture puis une écriture laisse passer deux requêtes simultanées.',
      solution:
        'Chaque écriture plafonnée s’exécute dans une transaction MongoDB qui incrémente d’abord le compteur writeSeq de la soirée. Deux transactions concurrentes entrent en WriteConflict ; la seconde est rejouée et recompte. Le même compteur entre dans l’ETag de la soirée : une soirée inchangée répond 304 sans relire ses films.',
      check: 'Test de course contre un MongoDB réel en replica set.',
      diagramLabel: 'Deux inscriptions simultanées à une soirée limitée à 12 participants',
      transactionA: 'Transaction A',
      transactionB: 'Transaction B',
      join: 'inscription',
      lock: 'writeSeq + 1',
      conflict: 'WriteConflict, rejouée',
      countFirst: 'compte 11 / 12',
      countSecond: 'compte 12 / 12',
      commit: 'commit',
      full: 'refus : complet',
    },
    hexagonal: {
      title: 'Architecture hexagonale vérifiée en CI',
      problem: 'Une règle d’architecture seulement documentée finit contournée.',
      solution:
        'Quatre couches : Domain, Application, Infrastructure, Controllers. {{useCases}} cas d’usage dépendent de {{ports}} ports ; {{repositories}} dépôts ont deux implémentations, MongoDB en production et mémoire dans les tests unitaires. {{rules}} familles de règles exécutables couvrent les dépendances entre couches, le graphe d’imports du front, les jetons de design et la compatibilité navigateur.',
      check:
        'Chaque règle a un cas qui échoue et un cas qui passe. Le hook pre-push et la CI les exécutent.',
      diagramLabel: 'Sens des dépendances entre les couches du serveur',
      pipeline: 'Pipeline HTTP',
      pipelineDetail: 'origine, session, débit',
      controllers: 'Controllers',
      controllersDetail: 'forme, codes HTTP',
      application: 'Application',
      applicationDetail: 'cas d’usage, ports',
      domain: 'Domain',
      domainDetail: 'règles, aucune dépendance',
      infrastructure: 'Infrastructure',
      infrastructureDetail: 'adaptateurs des ports',
    },
    contract: {
      title: 'Contrat OpenAPI typé de bout en bout',
      problem: 'Un DTO modifié côté serveur casse le front sans erreur de compilation.',
      solution:
        'Contrat OpenAPI exporté au build, fidèle au JSON réellement écrit : nullabilité, énumérations, enveloppe d’erreur. Types TypeScript générés depuis ce contrat, routes typées, réponses simulées des tests typées sur le même contrat.',
      check:
        'tsc échoue sur une route ou un champ inconnus. Une porte compare le contrat à celui de la version en production et refuse toute rupture.',
      diagramLabel: 'Chemin du contrat, du serveur au front',
      dto: 'Controllers et DTO',
      dtoDetail: 'C#',
      spec: 'openapi-v1.json',
      specDetail: 'export au build',
      types: 'openapiSchema.ts',
      typesDetail: 'types générés',
      compiler: 'tsc et tests',
      compilerDetail: 'champ inconnu : échec',
    },
    deletion: {
      title: 'Suppression de compte transactionnelle',
      problem:
        'La suppression d’un compte écrit dans {{count}} collections, et une collection ajoutée plus tard peut être oubliée.',
      solution:
        'Une seule unité de travail, transaction MongoDB en production : les {{count}} écritures sont validées ensemble ou annulées ensemble.',
      check:
        'Un test lit par réflexion chaque document persisté et refuse tout champ qui référence un compte sans être effacé, anonymisé ou exempté avec sa raison. Un test d’intégration vérifie l’annulation complète sur MongoDB.',
      diagramLabel: 'Collections écrites par la suppression d’un compte, dans une transaction',
      request: 'DELETE /auth/me',
      collectionsLabel: 'Collections écrites',
      transaction: 'transaction MongoDB',
      commit: 'commit',
      commitDetail: '{{count}} collections écrites',
      rollback: 'rollback',
      rollbackDetail: 'aucune écriture conservée',
    },
    delivery: {
      title: 'Chaîne de livraison',
      principle:
        'Rien ne part en production depuis un poste. Chaque commit de master passe par {{jobs}} jobs de CI : analyse statique, tests unitaires et d’intégration, tests end to end sur MongoDB, SonarCloud, audit des dépendances.',
      guards:
        'La production refuse un commit sans CI verte ou que la recette ne sert pas encore. Lighthouse mesure {{pages}} pages à chaque déploiement, sous des seuils bloquants. L’image de l’API validée en recette part telle quelle en production.',
      rollback:
        'Sans reconstruction : révisions Cloud Run et versions Hosting étiquetées par commit, procédure rejouable en recette.',
      diagramLabel: 'Étapes d’une mise en production',
      push: 'push sur master',
      ci: 'CI',
      ciDetail: '{{jobs}} jobs',
      staging: 'recette',
      stagingDetail: 'image construite',
      production: 'production',
      productionDetail: 'même image',
      probes: 'sondes',
      probesDetail: 'puis trafic',
    },
    agents: {
      title: 'Développement assisté par agents IA',
      principle:
        'Le dépôt est conçu pour être lu par un agent : une source unique de règles (AGENTS.md), des procédures versionnées de la fonctionnalité à la maintenance, chaque piège diagnostiqué consigné.',
      control:
        'L’agent écrit les tests puis le code, passe la revue de code et déploie. Trois décisions restent humaines : le cadrage, la maquette, la validation avant production.',
      diagramLabel: 'Partage des étapes d’une fonctionnalité entre humain et agent',
      framing: 'cadrage',
      mockup: 'maquette',
      code: 'TDD',
      review: 'revue de code',
      validation: 'validation',
      release: 'production',
      human: 'humain',
      agent: 'agent',
    },
  },
  security: {
    title: 'Sécurité',
    authentication: 'Authentification',
    authenticationValue:
      'Cookie de session HttpOnly et SameSite, passkeys (WebAuthn), double authentification TOTP, connexion Google et GitHub',
    passwords: 'Mots de passe',
    passwordsValue:
      'PasswordHasher d’ASP.NET Core Identity (PBKDF2), réencodage à la connexion quand le format évolue',
    abuse: 'Abus',
    abuseValue: '{{policies}} politiques de limitation de débit sur les routes sensibles',
    browser: 'Navigateur',
    browserValue:
      'HSTS préchargé, en-têtes d’isolation et refus de l’affichage en iframe, CSP stricte sur l’API, origines autorisées déclarées',
    dependencies: 'Dépendances',
    dependenciesValue:
      'Trivy sur les lockfiles et sur l’image de l’API, Gitleaks sur l’arbre de travail, Dependabot',
    cloud: 'Cloud',
    cloudValue:
      'Aucune clé de compte de service : fédération d’identité OIDC, une identité par environnement ; secrets dans Secret Manager ; journal d’audit des accès conservé 400 jours',
    privacy: 'RGPD',
    privacyValue:
      'Export et suppression du compte en libre-service, mesure d’audience seulement après consentement',
  },
  operations: {
    title: 'Exploitation',
    errors: 'Erreurs',
    errorsValue:
      'Sentry côté front et API, rattaché à la version déployée, sans donnée personnelle',
    alerts: 'Alertes',
    alertsValue:
      'Cloud Monitoring : disponibilité, latence p75, erreurs 5xx, parcours publics sondés, sauvegarde en retard',
    health: 'Santé',
    healthValue: '/health et /health/ready, qui interroge MongoDB et renvoie la version servie',
    tracing: 'Traçabilité',
    tracingValue: 'Journaux structurés, identifiant de requête renvoyé dans les réponses d’erreur',
    backups: 'Sauvegardes',
    backupsValue: 'Quotidiennes, restaurées dans une base de vérification avant publication',
  },
  thresholds: {
    title: 'Seuils bloquants',
    coverage: '{{front}} % / {{api}} %',
    coverageLabel: 'couverture de lignes exigée, front et API',
    integrationLabel: 'tests d’intégration sur MongoDB en replica set',
    accessibilityLabel: 'score d’accessibilité Lighthouse exigé sur {{pages}} pages',
    sonar: 'A',
    sonarLabel: 'SonarCloud sur toute la branche : aucune issue, 0 % de duplication',
  },
  choices: {
    title: 'Choix techniques',
    reason: 'Raison',
    tradeoff: 'Contrepartie',
    database: 'MongoDB plutôt que PostgreSQL',
    databaseReason:
      'Le document d’une soirée change de forme à chaque fonctionnalité : aucune migration de schéma par évolution.',
    databaseTradeoff:
      'Intégrité référentielle portée par le code et {{unique}} index uniques ; transactions grâce au replica set.',
    session: 'Cookie de session plutôt que JWT',
    sessionReason: 'Illisible depuis JavaScript, révocable côté serveur.',
    sessionTradeoff: 'API et front sous le même domaine parent.',
    hosting: 'Cloud Run plutôt que Kubernetes',
    hostingReason: 'Mise à l’échelle automatique, facturation à la requête, aucun cluster à tenir.',
    hostingTradeoff:
      'Aucun état fiable en mémoire : rappels déclenchés par Cloud Scheduler, flux temps réel relu en base.',
    front: 'Vite plutôt que Next.js',
    frontReason: 'Fichiers statiques sur CDN, aucun serveur de rendu à exploiter.',
    frontTradeoff: 'Pages publiques prérendues au build pour le référencement.',
  },
  closing: '{{count}} versions publiées depuis février 2026.',
  closingLink: 'Journal des versions',
};

export type TechStrings = DeepStringify<typeof techFr>;
