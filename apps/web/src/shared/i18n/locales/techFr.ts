import type { DeepStringify } from './deepStringify';

export const techFr = {
  seoTitle: 'Dossier technique',
  seoDescription:
    'Comment Movie Picker est construit : architecture, contrat d’API, tests, chaîne de livraison et méthode de travail.',
  ogImageAlt: 'Dossier technique de Movie Picker',
  railTitle: 'Sommaire',
  signature: 'Adrien Morand.',
  signatureText:
    'Projet personnel conçu, développé et exploité seul, de la première ligne à la mise en production. Les chiffres sont mesurés dans le dépôt au build, pas estimés.',
  hero: {
    eyebrow: 'Dossier technique',
    title: 'Comment Movie Picker est construit',
    byline: 'Par Adrien Morand, développeur backend .NET',
    sourceLink: 'Code source sur GitHub',
    sourceLinkAria: 'Code source sur GitHub, nouvel onglet',
    lead: 'Movie Picker aide un groupe à choisir un film sans y passer la soirée : chacun propose, tout le monde vote, une roue tranche. Je l’ai commencé en février 2026 pour un besoin réel dans mon entourage, et ça ne devait pas dépasser le stade du petit outil. C’est devenu une plateforme, puis mon projet de fin de master, et le service est aujourd’hui en ligne, ouvert au public, maintenu par moi seul.',
    leadIntent:
      'Depuis avril, mon groupe d’amis s’en sert presque chaque semaine : plus de 40 soirées à ce jour. C’est aussi mon terrain d’essai : j’y couvre toute la chaîne, du besoin métier à la mise en production, et le produit évolue avec les retours de ceux qui s’en servent.',
    metricLines: 'lignes de code',
    metricLinesDetail: 'dont {{share}} % de tests',
    metricLinesHint:
      'Lignes non vides des fichiers .ts, .tsx et .css du front et des .cs du serveur, tests compris, sans le code généré (types du contrat d’API, ces chiffres). Comptées au build, arrondies au millier.',
    metricEndpoints: 'routes HTTP',
    metricEndpointsHint:
      'Attributs [HttpGet], [HttpPost] et suivants, comptés dans les contrôleurs du serveur.',
    metricTests: 'tests automatisés',
    metricTestsHint:
      'Cas de test déclarés dans le dépôt, comptés au build : {{web}} côté front, {{api}} côté serveur et {{e2e}} end to end, répartis sur {{files}} fichiers. C’est la somme des trois étages de la pyramide de la section Tests.',
    metricCommits: 'commits',
    metricCommitsHint:
      'Commits de la branche principale depuis le premier jour du projet, comptés au build.',
    metricMonths: 'de développement',
    metricMonthsUnit: 'mois',
    metricMonthsHint:
      'Mois complets écoulés depuis le tout premier commit du dépôt, calculés au build.',
    metricCoverage: 'de couverture exigée',
    metricCoverageUnit: '%',
    metricCoverageHint:
      'Part de lignes que les tests du front doivent couvrir. En dessous de ce seuil, la chaîne d’intégration échoue et rien ne part en production.',
    stamp: 'Document mis à jour le {{update}}, chiffres relevés au build du {{build}}',
  },
  summary: {
    title: 'En une minute',
    item1:
      'Un produit en ligne et ouvert au public, conçu, développé et exploité seul depuis février 2026, avec un assistant IA dont le rôle est décrit en section {{method}}.',
    item2:
      'Un front React et TypeScript livré en fichiers statiques, une API .NET 10 en architecture hexagonale sur Cloud Run, une base MongoDB Atlas, et entre les deux un contrat OpenAPI que l’intégration continue vérifie.',
    item3:
      '{{tests}} tests automatisés, des tests unitaires aux parcours Playwright sur une vraie MongoDB, une couverture minimale qui bloque la livraison et SonarCloud tenu à zéro problème.',
    item4:
      'Rien ne part sans intégration continue verte : recette puis production, infrastructure décrite en Terraform, identités cloud sans clé, sauvegardes restaurées chaque nuit pour être vérifiées, retour arrière sans reconstruire.',
    item5:
      'Les choix techniques sont donnés avec leur prix quand ils en ont un, et ce qui reste à faire est nommé : la section {{trajectory}} liste les chantiers encore ouverts.',
  },
  figure: {
    scrollHint: 'Faites glisser',
    regionLabel: 'Schéma : {{title}}',
  },
  nav: {
    architecture: 'Architecture',
    choices: 'Choix techniques',
    ui: 'Interface',
    server: 'Serveur',
    contract: 'Le contrat',
    data: 'Modèle de données',
    feature: 'Une fonctionnalité',
    tests: 'Tests',
    ci: 'Intégration continue',
    infra: 'Infrastructure',
    quality: 'Mesures',
    production: 'Sécurité',
    method: 'Méthode de travail',
    trajectory: 'Trajectoire',
  },
  architecture: {
    title: 'Deux applications, une frontière nette',
    lead: 'Un front statique sur CDN, une API conteneurisée, une base managée. Ce qui compte : la frontière entre les deux est un contrat, pas une habitude.',
    caption:
      'Le trait bleu est le seul chemin entre le front et le serveur. Les flèches en pointillés vont dans le sens de l’appel.',
    structureHeading: 'Comment les deux moitiés tiennent ensemble',
    boundary: 'Frontière',
    boundaryValue:
      'Le serveur expose {{endpoints}} points d’entrée HTTP ; le front ne passe que par ceux de /api/v1, décrits par un contrat que la chaîne rejoue à chaque envoi.',
    boundaryHint:
      'Aucun accès direct à la base depuis le navigateur : tout passe par ces routes, et le contrat sert de frontière vérifiable.',
    stateless: 'Rien qui ne vive qu’en mémoire',
    statelessValue:
      'L’hébergeur peut lancer jusqu’à cinq instances du serveur, alors rien de ce qui doit durer ne vit dans le processus : ni session, ni minuterie, ni tâche de fond. Ce qui y vit est une copie jetable de la base : les sessions, gardées 30 secondes avant d’être relues, les fiches TMDB, et le flux en direct d’une soirée, qui relit son document chaque seconde tant qu’un participant l’écoute.',
    statelessHint:
      'Les clés qui signent les cookies sont rangées en base, ce qui évite de déconnecter tout le monde à chaque déploiement. Le prix de ces copies est connu : une session révoquée reste valable jusqu’à 30 secondes sur les autres instances.',
    deploys: 'Deux déploiements',
    deploysValue:
      'Le front part sur le CDN, le serveur en image conteneurisée, et le serveur d’abord : un front publié ne parle jamais à un serveur plus ancien que lui.',
    deploysHint:
      'Deux étapes distinctes dans la chaîne : une correction de style ne redéploie pas le serveur, mais une moitié ne part seule que si l’autre n’a pas changé depuis la version servie.',
    servicesHeading: 'Les services extérieurs branchés au serveur',
    servicesNote:
      'Aucun n’est indispensable au fonctionnement : chacun a un comportement défini quand sa clé manque ou quand il ne répond pas, et le serveur démarre sans eux.',
    tmdb: 'TMDB',
    tmdbValue:
      'Métadonnées, genres et affiches. Les fiches et les affiches sont mises en cache, et une panne est retenue quelques minutes plutôt que réessayée à chaque requête.',
    tmdbHint:
      'The Movie Database, la base ouverte qui fournit titres, résumés, genres et affiches.',
    letterboxd: 'Letterboxd',
    letterboxdValue:
      'Import de la watchlist et des films vus depuis le profil public. Sans API publique, la page est lue telle quelle, une fois par 24 heures et par compte : la watchlist entière, et pour les films vus la seule page que Letterboxd sert encore, complétée par le journal. L’historique complet arrive par l’import du fichier d’export de Letterboxd, lu côté serveur puis importé par lots de 50.',
    letterboxdHint:
      'Réseau social de cinéphiles : la liste publique d’un profil est lue puis rapprochée du catalogue.',
    oauth: 'Google, GitHub',
    oauthValue:
      'Connexion déléguée. Un fournisseur non configuré disparaît de l’écran au lieu d’échouer, et la connexion par mot de passe reste disponible.',
    oauthHint:
      'Délégation d’identité : le mot de passe reste chez le fournisseur, l’application ne reçoit qu’un jeton.',
    push: 'Web Push',
    pushValue:
      'Notifications navigateur, protocole VAPID. Un abonnement que le navigateur déclare expiré est effacé de la base au premier envoi qui le rencontre.',
    pushHint:
      'VAPID signe chaque notification pour prouver au navigateur quel serveur en est à l’origine.',
    email: 'Resend',
    emailValue:
      'Envoi des courriels de réinitialisation de mot de passe. Sans clé configurée, le message part dans les journaux du serveur au lieu de faire échouer le démarrage.',
    emailHint:
      'Service d’envoi transactionnel : le courriel part par un appel d’API plutôt que par un serveur de messagerie à administrer.',
    kofi: 'Ko-fi',
    kofiValue:
      'Dons. C’est Ko-fi qui appelle le serveur : l’appel porte un jeton partagé, il est limité en débit, et il est refusé si le jeton ne correspond pas.',
    kofiHint:
      'Plateforme de dons pour créateurs ; le soutien confirmé apparaît ensuite comme un badge sur le profil.',
    scheduler: 'Cloud Scheduler',
    schedulerValue:
      'Appelle le serveur à heure fixe : toutes les 30 minutes pour les rappels de soirée, toutes les cinq heures pour recharger le catalogue de l’accueil, chaque nuit pour les soirées récurrentes puis pour les soirées terminées, et chaque matin pour la relance de note. Les routes sont ouvertes sur internet : chaque appel porte un jeton signé par Google pour l’identité du planificateur, que le serveur vérifie, et un appel échoué est retenté trois fois.',
    schedulerHint:
      'Planificateur de Google Cloud : il appelle une adresse à l’heure dite, ce qui remplace une minuterie vivant dans le serveur.',
    issues: 'GitHub Issues',
    issuesValue:
      'Une suggestion envoyée dans l’app ouvre une issue. Sans jeton, l’envoi est ignoré et journalisé plutôt que renvoyé en erreur.',
    issuesHint:
      'Le suivi de bugs de GitHub, alimenté directement par le formulaire de suggestion de l’app.',
  },
  trajectory: {
    title: '{{months}} mois, {{shipped}} étapes livrées',
    lead: '{{commits}} commits depuis février 2026. Jusqu’à la V1.7, chaque palier est parti en production avant que le suivant ne s’ouvre ; depuis, chaque amélioration part seule. Les {{planned}} derniers repères sont la suite prévue, pas du travail fait.',
    plannedBadge: 'à venir',
    currentBadge: 'en cours',
    unplannedSpan: 'Le backlog',
    unplannedDetail:
      'Une trentaine d’idées rangées par thème, sans date ni numéro de version. Chacune se tire quand un retour d’usage la justifie.',
    techHeading: 'Les chantiers techniques ouverts',
    sharedCache: 'Cache partagé entre instances',
    sharedCacheHint:
      'Les recherches et les fiches TMDB vivent encore dans la mémoire de chaque instance : deux instances refont le même appel, et un redémarrage repart à froid. L’accueil, les collections et l’enrichissement des films passent déjà par un cache commun en base, le modèle à reprendre pour le reste.',
    containerTwice: 'Le conteneur décrit à deux endroits',
    containerTwiceHint:
      'Les secrets montés et les variables du serveur sont décrits dans la chaîne de déploiement et dans Terraform, qui décrit seul les cinq jobs planifiés ; tant que la version voyage en variable plutôt que dans l’image, la chaîne fait foi et la description suit.',
    sentryToken: 'Un jeton de dépôt reste',
    sentryTokenHint:
      'Tout le reste est sans clé ; le jeton qui envoie les source maps à Sentry est encore un secret de dépôt, à ranger derrière un environnement.',
    scopedAccess: 'Trois accès plus larges que leur usage',
    scopedAccessHint:
      'Le jeton GitHub que le serveur utilise pour ouvrir les issues, l’utilisateur de base que l’API et la sauvegarde partagent, et le droit de publication de la recette, que l’hébergement ne sait pas borner à un site, dépassent ce qu’ils servent. Les trois corrections passent par une console et sont écrites pas à pas.',
    hindsightHeading: 'Ce que je referais autrement',
    hindsightStackTitle: 'Partir sur .NET dès le premier jour',
    hindsightStackText:
      'Le serveur a commencé en Node et Express, puis a été réécrit en ASP.NET Core un mois plus tard. La réécriture à contrat identique s’est bien passée, mais ce mois aurait servi le produit.',
    hindsightMobileTitle: 'Une seule application avant deux',
    hindsightMobileText:
      'Une application Expo a été menée à parité avec le site, puis gelée en mai 2026 : la PWA couvrait déjà l’usage, et chaque fonctionnalité se payait deux fois.',
    hindsightAccountsTitle: 'L’hôte est un compte, pas un lien',
    hindsightAccountsText:
      'Les premières soirées confiaient les droits d’hôte à un jeton glissé dans l’adresse. Le remplacer par des comptes a demandé une migration, et l’API ignore encore l’ancien en-tête pour ne pas casser les fronts gardés en cache.',
    hindsightNamingTitle: 'Fixer les conventions de l’API avant le premier client',
    hindsightNamingText:
      'Les réponses de soirée portent encore _id, hérité de l’API Node, quand les nouvelles disent id : une route publiée ne se renomme plus sans vivre en double pendant une version.',
    techLead: 'Ce qui n’est pas fait, et qui est nommé plutôt que passé sous silence.',
    mvpWhen: 'Février 2026',
    mvpWhat: 'MVP',
    mvpDetail:
      'Le parcours entier d’une soirée, du lien de partage au film tiré. La chaîne de déploiement existe avant la première fonctionnalité.',
    mvpHint:
      'L’objectif était de valider le parcours, pas la technique : la production existe dès les premiers jours.',
    mvpItem1: 'Créer une soirée',
    mvpItem2: 'Proposer et voter',
    mvpItem3: 'Tirage à la roue',
    mvpItem4: 'Lien de partage',
    mvpItem5: 'Déploiement automatisé',
    dotnetWhen: 'Mars 2026',
    dotnetWhat: 'Migration du serveur',
    dotnetDetail:
      'Node et Express remplacés par ASP.NET Core sans changer une route ni un champ JSON. Le front sert de témoin et ne bouge pas.',
    dotnetHint:
      'La bascule est faite à contrat identique : si le front continue de fonctionner sans modification, la migration est réussie.',
    dotnetItem1: 'ASP.NET Core',
    dotnetItem2: 'Routes identiques',
    dotnetItem3: 'Architecture en couches',
    dotnetItem4: 'Image Docker',
    v1When: 'Mai 2026',
    v1What: 'V1',
    v1Detail:
      'Le démonstrateur devient un service : comptes, réglages de soirée, deux langues, et une chaîne qui peut refuser un push.',
    v1Hint:
      'Premier palier où une machine, et non une relecture, décide si le code atteint la production.',
    v1Item1: 'Comptes et mot de passe oublié',
    v1Item2: 'Réglages de soirée par l’hôte',
    v1Item3: 'Marqueur déjà vu',
    v1Item4: 'Disponibilité streaming',
    v1Item5: 'Thème sombre',
    v1Item6: 'Français et anglais',
    v1Item7: 'Analyse statique bloquante',
    v11When: 'Mai 2026',
    v11What: 'V1.1',
    v11Detail:
      'Fiches films enrichies, ouverture directe vers les plateformes, et les premières notifications hors de l’onglet.',
    v11Hint:
      'Palier de confort : peu de structure nouvelle, beaucoup de valeur perçue côté utilisateur.',
    v11Item1: 'Note, durée, bande-annonce',
    v11Item2: 'Liens streaming directs',
    v11Item3: 'Soirées passées',
    v11Item4: 'Couleur personnalisable',
    v11Item5: 'Notifications push VAPID',
    v11Item6: 'Application installable',
    v12When: 'Juin 2026',
    v12What: 'V1.2',
    v12Detail:
      'La dimension sociale arrive, et avec elle le consentement : aucun script tiers ne se charge avant un choix explicite.',
    v12Hint: 'Le bandeau de consentement est posé avant l’analytics, jamais l’inverse.',
    v12Item1: 'Profils publics',
    v12Item2: 'Abonnements entre membres',
    v12Item3: 'Notifications in-app',
    v12Item4: 'Statistiques de profil',
    v12Item5: 'Consentement granulaire',
    v12Item6: 'Analytics produit',
    v13When: 'Juin à juillet 2026',
    v13What: 'V1.3',
    v13Detail:
      'La roue devient une vraie roue, le compte devient exportable et supprimable, et l’accessibilité est auditée écran par écran.',
    v13Hint: 'Palier réglementaire : le produit devient ouvrable à des tiers sans dette juridique.',
    v13Item1: 'Roue animée',
    v13Item2: 'Export et suppression RGPD',
    v13Item3: 'Recherche avancée',
    v13Item4: 'Location et achat',
    v13Item5: 'Refonte de la page soirée',
    v13Item6: 'Accessibilité auditée',
    v13Item7: 'Capture des erreurs',
    v14When: 'Août 2026',
    v14What: 'V1.4',
    v14Detail:
      'Le produit s’ouvre sur l’extérieur : identités déléguées, bibliothèque personnelle et données importées d’un service tiers.',
    v14Hint:
      'Le plus gros palier en volume : cinq surfaces produit nouvelles et trois intégrations externes.',
    v14Item1: 'Watchlist personnelle',
    v14Item2: 'Synchronisation Letterboxd',
    v14Item3: 'Connexion Google et GitHub',
    v14Item4: 'Choix manuel du gagnant',
    v14Item5: 'Dons Ko-fi',
    v14Item6: 'Série de soirées',
    v14Item7: 'Proposer une idée',
    v15When: 'Septembre 2026',
    v15What: 'V1.5',
    v15Detail:
      'Les valeurs d’interface deviennent un jeu fermé vérifié par script, et la racine du site redevient une page publique.',
    v15Hint:
      'Les règles d’interface passent du document au script : une valeur en dur fait échouer la construction.',
    v15Item1: 'Jetons de design fermés',
    v15Item2: 'Contrôle automatique du CSS',
    v15Item3: 'Primitives partagées',
    v15Item4: 'Accueil public refondu',
    v15Item5: 'Ce dossier technique',
    v16When: 'Septembre 2026',
    v16What: 'V1.6',
    v16Detail:
      'La boucle sociale ouverte en V1.2 se referme et la soirée devient un rituel : elle se répète, se rejoue depuis un modèle et peut couronner plusieurs films.',
    v16Hint:
      'Le mode tournoi a quitté ce palier pour le backlog : son coût dépassait à lui seul celui des cinq autres items réunis.',
    v16Item1: 'Recherche d’utilisateurs',
    v16Item2: 'Soirées récurrentes',
    v16Item3: 'Modèles de soirée',
    v16Item4: 'Plusieurs gagnants',
    v16Item5: 'Plage de votes réglable',
    v16Item6: 'Watchlist d’un autre compte',
    v17When: 'Novembre 2026',
    v17What: 'V1.7',
    v17Detail:
      'La boucle se ferme après la soirée : chacun note le film vu, le recap se partage et ramène de nouveaux hôtes, et le profil se personnalise.',
    v17Hint:
      'La note et le partage étaient les deux maillons du parcours où l’application ne faisait encore rien, et le partage est le seul qui ramène du monde de l’extérieur.',
    v17Item1: 'Note d’un film vu',
    v17Item2: 'Relance du lendemain',
    v17Item3: 'Page recap publique',
    v17Item4: 'Partage en story',
    v17Item5: 'Top 3 films préférés',
    v17Item6: 'Photo de profil',
    v17Item7: 'Pioche dans la watchlist',
    since17When: 'Novembre 2026',
    since17What: 'Après la V1.7',
    since17Detail:
      'Une quarantaine de versions livrées une à une : la soirée se suit en direct, les listes se multiplient et se partagent, les amis se retrouvent en groupes qui ont leur classement, et une seule recherche couvre tout le site.',
    since17Hint:
      'Livrées en flux continu, chacune avec son numéro de version ; le journal des versions, en pied de page, les détaille une à une.',
    since17Item1: 'Une page par film',
    since17Item2: 'Soirée en direct',
    since17Item3: 'Mes listes',
    since17Item4: 'Groupes d’amis',
    since17Item5: 'Classement d’un groupe',
    since17Item6: 'Statistiques du profil',
    since17Item7: 'Recherche globale',
    flowWhen: 'Depuis novembre 2026',
    flowWhat: 'Flux continu',
    flowDetail:
      'Plus de palier : chaque amélioration part en production le jour où elle est prête, avec son propre numéro de version, calculé à partir du journal des changements.',
    flowHint:
      'La version n’est plus une promesse de contenu mais la trace de ce qui est vraiment en ligne : le tag et la release ne naissent qu’au déploiement en production.',
    flowItem1: 'Une version par livraison',
    flowItem2: 'Tag et release à la mise en ligne',
    flowItem3: 'Journal des versions',
    nextWhen: 'Ensuite',
    nextWhat: 'Prochainement',
    nextDetail:
      'Les entrées en file, dans l’ordre où elles se prennent : la page d’un groupe d’abord, puis les paramètres revus, des avatars de cinéma, une page d’ajout de film reprise, et ensuite des films suivis jusqu’aux plateformes, plus de cartes au bilan, des cadres d’avatar, davantage à faire sans compte et une inscription repensée.',
    nextHint:
      'L’usage se mesure depuis la 1.16.0 : chaque entrée se juge ensuite sur ce qu’elle change dans les chiffres.',
    nextItem1: 'Page d’un groupe',
    nextItem2: 'Paramètres revus',
    nextItem3: 'Avatars de cinéma',
    nextItem4: 'Ajout de film et pioche filtrée',
    nextItem5: 'Alerte d’arrivée en streaming',
    nextItem6: 'Top 500 Letterboxd',
    nextItem7: 'Film ouvert sur sa plateforme',
    nextItem8: 'Trois cartes de plus au bilan',
    nextItem9: 'Cadres d’avatar',
    nextItem10: 'Plus de choses sans compte',
    nextItem11: 'Inscription et accueil revus',
    v2When: 'Sans date annoncée',
    v2What: 'V2',
    v2Detail:
      'Une application mobile native, pleinement intégrée à la plateforme. Le prototype de cours a été archivé plutôt que rafistolé.',
    v2Hint:
      'Aucune date annoncée : elle se décidera sur l’usage de la version web, pas sur un calendrier.',
    v2Item1: 'Application native',
    v2Item2: 'Notifications système',
    v2Item3: 'Parcours complet hors navigateur',
  },
  ui: {
    title: 'Découpé par usage, pas par type de fichier',
    lead: '{{features}} domaines dont les dépendances entre eux sont déclarées dans une table, un socle partagé qui n’en connaît aucun, et une couche d’application au-dessus qui assemble les pages. Vérifié mécaniquement : le socle est une feuille du graphe, une arête absente de la table ou un cycle font échouer la construction.',
    design: 'Design',
    designValue:
      'Jetons fermés : aucune valeur littérale acceptée en CSS, et tout état de survol confiné aux appareils qui en ont un.',
    designHint:
      'Un jeton est une variable CSS unique pour une couleur, un espacement ou une taille de texte. Un survol laissé libre reste collé après un appui sur mobile, d’où la condition.',
    data: 'Données serveur',
    dataValue:
      'Un cache client tient les réponses de l’API. Une écriture invalide les vues concernées au lieu de recharger la page.',
    dataHint:
      'TanStack Query range chaque réponse sous une clé, sert le cache pendant qu’il rafraîchit en arrière-plan, et expose les états de chargement et d’erreur au composant.',
    loading: 'Chargement à la demande',
    loadingValue:
      '{{routes}} écrans téléchargés seulement quand on y va, et les dépendances rangées à part du code applicatif.',
    loadingHint:
      'Le premier écran n’emporte pas le reste de l’application, et les paquets de dépendances restent en cache du navigateur d’une version à la suivante.',
    offline: 'Hors ligne',
    offlineValue:
      'Installable, coquille et vitrine en cache ; la dernière soirée ouverte reste lisible et ses votes attendent le réseau.',
    offlineHint:
      'Le service worker garde la coquille de l’app et la vitrine du catalogue pour démarrer vite ; la dernière soirée ouverte est gardée sur l’appareil, et un vote fait sans réseau part tout seul au retour de la connexion.',
    languages: 'Langues',
    languagesValue: 'Français et anglais, bascule sans rechargement.',
    languagesHint:
      'Les textes viennent d’un dictionnaire par langue, vérifié à la compilation contre les clés du français.',
    a11y: 'Accessibilité',
    a11yValue: 'Audit automatisé sur {{views}} vues à chaque exécution des tests.',
    a11yHint:
      'axe-core rejoue les règles WCAG sur le rendu de chaque vue pendant la suite de tests.',
  },
  server: {
    title: 'Le métier ne connaît ni la base ni le web',
    lead: 'Quatre couches, une seule règle : tout pointe vers l’intérieur. Vérifiée à chaque exécution de la CI, pas seulement écrite.',
    caption:
      '{{ports}} ports, {{repositories}} dépôts implémentés deux fois : en mémoire et sur MongoDB.',
    noteLead: 'Ce qui tient la frontière',
    requestHeading: 'Le trajet d’une requête',
    requestNote:
      'Les mêmes {{useCases}} cas d’usage servent les tests unitaires et la production : ce qui change, c’est l’implémentation branchée derrière les ports.',
    rules: 'Cloisons vérifiées',
    rulesValue:
      'Le domaine ne peut importer que System et lui-même. L’application ignore MongoDB, le framework web et l’infrastructure. Un contrôleur ne touche jamais la persistance.',
    rulesHint:
      'Ce ne sont pas des consignes : le contrôle lit les using de chaque fichier, repère aussi les types du web que le SDK importe sans using écrit, et fait échouer la construction au premier écart.',
    versioning: 'La version en un seul endroit',
    versioningValue:
      'Le préfixe /api/v1 est une constante unique, jamais recopiée dans une route. Le contrat exporté et les types du front en héritent.',
    versioningHint:
      'Une route qui écrirait son préfixe à la main pourrait diverger du contrat sans que rien ne le signale.',
    health: 'Deux sondes de santé',
    healthValue:
      '/health répond aussitôt qu’un processus est vivant. /health/ready interroge la base et renvoie 503 si elle ne répond pas, avec la durée mesurée et la version déployée.',
    healthHint:
      'L’hébergeur distingue ainsi une instance qui démarre d’une instance qui ne peut pas servir.',
  },
  contract: {
    title: 'La frontière est un fichier, pas une convention',
    lead: 'Le contrat OpenAPI est exporté depuis le serveur à chaque construction et décrit le JSON qu’il écrit vraiment. Le front en tire la liste des routes qu’il peut appeler, garde ses propres types de réponse, et un test au niveau des types vérifie qu’ils ne lisent aucun champ absent du contrat.',
    export: 'Export du contrat',
    exportValue:
      'Le serveur sérialise son OpenAPI depuis les contrôleurs, avec les règles qu’il applique : une propriété qui n’est jamais nulle est requise, une erreur a la forme de l’enveloppe réellement renvoyée, une chaîne aux valeurs fermées devient une énumération.',
    exportHint:
      'Le script openapi:sync démarre l’application, écrit le contrat dans artifacts/openapi-v1.json puis régénère les types du front : les deux fichiers changent dans le même commit que le serveur.',
    types: 'Types du front confrontés',
    typesValue:
      'Le front garde ses propres types de réponse, écrits pour son usage. Un test les confronte au contrat et refuse de compiler si l’un d’eux lit un champ que le serveur n’expose pas.',
    typesHint:
      'openapi-typescript produit openapiSchema.ts. Le code applicatif n’en tire que la liste des routes ; les réponses simulées des tests en tirent leur type, si bien qu’un champ renommé côté serveur casse leur compilation.',
    drift: 'Détection de dérive',
    driftValue:
      'La CI régénère les types et échoue si le fichier versionné ne correspond plus au contrat exporté.',
    driftHint:
      'openapi:types:check compare la sortie fraîche au fichier commité. Un second script, joué avant chaque push et en intégration continue, compare le contrat de la dernière version publiée à celui du commit et refuse une route ou une propriété disparue : le front d’avant tourne encore quelques jours dans les navigateurs.',
    note: 'Deux filets de portée différente. Le premier est complet : toute route que le front appelle doit figurer parmi les {{routes}} chemins du contrat, sinon la compilation échoue. Le second va plus loin mais couvre moins : il confronte champ par champ les {{checked}} types que le front écrit lui-même, réponses et corps de requête, à un contrat qui décrit {{total}} réponses ; les autres, le front les lit sans leur donner de nom, ou ne les lit pas, comme les sondes de santé. Dans l’autre sens, les adresses du front que le serveur écrit dans un courriel ou une notification viennent d’une seule table, qu’un test du front compare à la sienne.',
  },
  data: {
    title: 'Neuf collections au cœur, et des écritures tout ou rien',
    lead: 'L’intégrité ne vient pas du moteur : elle vient des index uniques posés au démarrage et des transactions ouvertes pour toute écriture qui touche plusieurs documents.',
    modelCaption:
      'Les traits sont les identifiants qui relient les documents. Users et Events sont encadrés parce que tout le reste s’y rattache : chaque autre document porte l’un ou l’autre.',
    caption:
      'Supprimer un compte touche douze collections dans une seule transaction, dont deux anonymisées plutôt que vidées : aucun état intermédiaire n’est observable. Les sessions du compte sont révoquées juste après.',
    atomicity: 'Atomicité',
    atomicityValue:
      'Toute écriture groupée passe par une unité de travail, et ne peut pas s’arrêter à mi-chemin.',
    atomicityHint:
      'Une transaction regroupe plusieurs écritures : soit toutes aboutissent, soit aucune. Les soirées créées et les participations restent, l’identité en moins, pour ne pas amputer les données des autres participants.',
    uniqueness: 'Unicité',
    uniquenessValue:
      '{{unique}} index uniques refusent les doublons dans le moteur : un e-mail, un pseudo, un lien de soirée, un vote par participant et par film.',
    uniquenessHint:
      'Un moteur documentaire ne connaît pas les clés étrangères : ces index sont ce qui empêche deux comptes de partager un e-mail ou un participant de voter deux fois.',
    expiry: 'Expirations automatiques',
    expiryValue:
      '{{ttl}} index à expiration font le ménage dans le moteur : sessions, jetons de mot de passe, notifications, marqueurs anti-doublon, compteurs de limitation, présence en soirée, caches du catalogue et des affiches, journal des dons.',
    expiryHint:
      'Aucune tâche de fond ne tourne pour ça : le moteur purge seul, et le serveur n’a aucune minuterie à tenir.',
    inventory: 'Inventaire des index',
    inventoryValue:
      'Un test compare les {{indexes}} index réellement créés à une liste attendue : nom, unicité et expiration. En ajouter un sans le déclarer casse la construction.',
    inventoryHint:
      'Trois garanties ne tiennent qu’à ces index : l’expiration des sessions, celle des jetons de réinitialisation et celle des compteurs de limitation de débit.',
    migrations: 'Migrations',
    migrationsValue:
      'Datée, idempotente, appliquée une fois au démarrage puis consignée. {{migrations}} en production.',
    migrationsHint:
      'Idempotente veut dire qu’une deuxième exécution ne change plus rien au résultat de la première. Une migration se retire quand plus aucune sauvegarde restaurable ne la précède, sinon une restauration ramènerait des données qu’elle ne corrigerait plus.',
    isolation: 'Isolation',
    isolationValue:
      'Bases dev et prod séparées, avec refus de démarrer si un environnement vise la mauvaise.',
    isolationHint:
      'Le garde-fou compare le nom de la base à l’environnement et refuse de démarrer en cas de mélange.',
    posters: 'Affiches',
    postersValue:
      'Récupérées une fois puis servies depuis le serveur. Chaque consultation repousse leur expiration ; sans accès pendant {{days}} jours, elles sortent du cache.',
    postersHint:
      'Les images sont copiées côté serveur : un changement d’URL chez le fournisseur ne casse plus l’affichage.',
  },
  tests: {
    title: '{{tests}} tests automatisés, et une couverture qui bloque',
    lead: 'Trois familles, de la plus rapide à la plus lente : le domaine sans dépendances, le serveur contre une vraie base, le produit dans un navigateur. Chacune répond à une question que les autres ne posent pas.',
    caption:
      'Couverture bloquante côté front : {{lines}} % de lignes, {{functions}} % de fonctions, {{branches}} % de branches. Côté serveur aussi : {{apiLines}} % de lignes sur la suite unitaire, et {{mongoLines}} % sur les seuls adaptateurs Mongo, que seule la suite branchée sur une vraie base exécute.',
    unit: 'Tests unitaires',
    unitValue: '{{count}} cas, sans base ni réseau, sur les doublures en mémoire.',
    unitHint:
      'Ils couvrent le domaine, les cas d’usage et les composants d’interface isolés de leurs dépendances.',
    integration: 'Tests d’intégration',
    integrationValue: '{{count}} cas rejoués contre une vraie MongoDB, transactions comprises.',
    integrationHint:
      'C’est le seul chemin qui exécute réellement les adaptateurs Mongo et les transactions ; la CI le joue juste après les tests unitaires du serveur, et la base en mémoire n’y remplace jamais la vraie.',
    e2e: 'Tests end to end',
    e2eValue:
      '{{count}} cas Playwright qui pilotent Chromium contre le front compilé et le serveur démarré.',
    e2eHint:
      'Le serveur y parle à une vraie MongoDB en replica set, comme en production, et seuls les services tiers sont bouchonnés : le parcours est vrai, l’environnement reste déterministe.',
    howHeading: 'Comment ils sont écrits',
    doubles: 'Doublures en mémoire',
    doublesValue:
      '{{repositories}} dépôts implémentés deux fois : sur MongoDB pour la production, en mémoire pour les tests unitaires.',
    doublesHint:
      'Ce n’est pas une bibliothèque de simulacres : ce sont de vraies implémentations, tenues par les mêmes interfaces.',
    harness: 'Serveur réel en test',
    harnessValue:
      'La suite d’intégration démarre l’application entière en mémoire et l’interroge en HTTP, contre une MongoDB en conteneur.',
    harnessHint:
      'WebApplicationFactory monte le vrai pipeline ASP.NET Core ; seule la base et les services tiers sont substitués.',
    replica: 'MongoDB en replica set',
    replicaValue:
      'Le conteneur de test est créé à la volée en replica set, sinon les transactions ne pourraient pas être testées.',
    replicaHint:
      'Chaque classe de test reçoit sa propre base jetable : les tests ne se marchent pas dessus. Un seul script démarre ce replica set, sur le poste, en CI et pour vérifier les sauvegardes.',
    stubs: 'Services tiers bouchonnés',
    stubsValue:
      'TMDB et Letterboxd sont remplacés par des bouchons que deux variables d’environnement activent.',
    stubsHint:
      'Sans cela, la suite dépendrait de la disponibilité et des quotas de deux sites externes. L’envoi d’e-mail et les issues GitHub, eux, tombent sur leur repli faute de clé configurée.',
    first: 'Le test avant le code',
    firstValue:
      'Fonctionnalité comme correctif : le test qui décrit le comportement attendu est écrit et échoue avant l’implémentation.',
    firstHint:
      'Sur un bug, le test doit reproduire le symptôme avant la correction, sinon rien ne prouve que la cause a été traitée.',
    network: 'Réseau simulé côté front',
    networkValue:
      '{{files}} fichiers de test montent un serveur HTTP simulé et répondent aux vraies requêtes des écrans, sans jamais sortir sur le réseau.',
    networkHint:
      'Les composants appellent l’API normalement : c’est la couche réseau qui est interceptée, pas le code de l’application. Les réponses simulées des nouveaux tests sont typées sur le contrat d’API.',
  },
  ci: {
    title: '{{jobs}} étapes automatisées avant la production',
    lead: 'Deux chaînes. Les contrôles tournent sur chaque commit de master et de chaque demande de fusion ; le déploiement se lance sur commande, recette d’abord, et ne part que s’ils sont tous verts sur ce commit.',
    caption:
      'En haut, sur une demande de fusion, le filtre de périmètre décide quelles colonnes tournent ; sur master, toutes tournent, et gitleaks comme lint workflows lui échappent toujours. sonar n’attend que la suite front : il construit et teste lui-même le serveur. En bas, la chaîne de déploiement exige une CI verte sur le commit, refuse de ne livrer qu’une moitié, et la production reprend l’image que la recette sert. Le dernier maillon vérifie que chaque cible est partie, pas seulement que rien n’a échoué.',
    pipelineHeading: 'Ce qui tient la chaîne',
    trigger: 'Déclenchement',
    triggerValue:
      'Toute poussée sur master et toute demande de fusion vers master lancent la chaîne. Le code n’a pas d’autre branche durable : chaque livraison part d’une branche courte, rejoint master le jour où elle est prête et part en production dans la journée, avec sa propre version.',
    triggerHint:
      'Une poussée ne déclenche la chaîne que sur master : une branche courte n’est jouée que par sa demande de fusion, robot de dépendances compris, pour ne pas lancer deux fois la chaîne sur le même commit.',
    scope: 'Périmètre calculé',
    scopeValue:
      'Sur une demande de fusion, un premier job compare les fichiers modifiés et décide quelles branches du graphe tournent : une correction de style ne rejoue pas la suite serveur. Sur master, tout tourne.',
    scopeHint:
      'Le filtre garde courtes les demandes de fusion. Sur master il est levé : un commit de documentation posé après un commit rouge donnait une chaîne verte par vacuité, que le déploiement aurait acceptée.',
    secrets: 'Recherche de secrets',
    secretsValue:
      'Un balayage cherche clés et jetons dans l’arbre de travail à chaque exécution, sans filtre de périmètre. Une correspondance rend la chaîne rouge, donc interdit tout déploiement.',
    secretsHint:
      'Le même script tourne sur le poste dans la vérification complète ; la plateforme refuse en plus un push qui contiendrait une clé reconnue.',
    image: 'Image étiquetée',
    imageValue:
      'Le serveur part en image conteneurisée, étiquetée par l’empreinte du commit et poussée dans le registre par la mise en recette ; la production reprend cette image telle quelle, rescannée mais jamais reconstruite.',
    imageHint:
      'Le déploiement pointe une image précise plutôt qu’une étiquette mouvante : revenir en arrière consiste à repointer la précédente.',
    guard: 'Garde-fou de déploiement',
    guardValue:
      'Un premier contrôle refuse de ne livrer qu’une moitié quand l’autre a changé depuis la version servie. Un dernier job compare ce qui a été demandé au résultat de chaque déploiement et échoue si une cible n’est pas partie, en recette comme en production.',
    guardHint:
      'Les deux existent parce que le cas s’est produit : des jobs sautés ont laissé la chaîne verte alors que la production était à moitié à jour, un job sauté n’étant pas un job en échec, et un front livré seul a servi un matin des fiches sans année ni note, sur un serveur resté en arrière.',
    caches: 'Chaîne mise en cache',
    cachesValue:
      'Dépendances npm et NuGet, tâches Turbo et cache de l’analyse Sonar sont conservés d’une exécution à l’autre. La construction de l’image et la base de vulnérabilités, elles, n’y touchent jamais.',
    cachesHint:
      'Un cache que les jobs qui exécutent le code des dépendances peuvent écrire aveuglerait le scan qui le relit. Chaque job porte aussi un délai maximal, pour qu’une étape bloquée ne retienne pas la chaîne indéfiniment.',
    otherPipelines: 'Quatre autres chaînes, hors du graphe principal',
    rollback: 'retour arrière',
    rollbackHint:
      'Déclenchable sur commande, une chaîne pour le serveur et une pour le front : la révision ou la version publiée précédente reprend le trafic, sans rien reconstruire.',
    terraform: 'infrastructure',
    terraformHint:
      'Planifie un changement de l’infrastructure sur sa pull request. Sur master, deux plans en lecture seule précèdent l’application, qu’un relecteur doit approuver, et seulement si une ressource change. Chaque lundi, le même plan rejoué passe au rouge si l’infrastructure a bougé hors du dépôt.',
    backup: 'sauvegarde',
    backupHint:
      'Chaque nuit, un export de la base part dans un bucket privé, relu et restauré sur le runner avant d’être retenu ; trente jours de rétention, 400 pour une copie mensuelle, et une alerte si aucune archive n’est arrivée depuis 36 heures, parce qu’une chaîne planifiée que la plateforme désactive en silence n’échoue jamais.',
    securityScan: 'analyse de sécurité',
    securityScanHint:
      'Chaque lundi, indépendante des envois de code, pour attraper les failles publiées après coup : les verrous de dépendances, l’image de base que la production exécute et la description Terraform.',
  },
  production: {
    title: 'Ce qui protège la production',
    lead: 'Chaque garde-fou est rattaché à un mécanisme précis plutôt qu’à une intention.',
    passwords: 'Mots de passe',
    passwordsValue:
      'Jamais stockés, seulement leur empreinte salée issue d’une dérivation à itérations. Un format devenu obsolète est réencodé à la connexion suivante.',
    passwordsHint:
      'Le sel rend deux mots de passe identiques indiscernables en base, et les itérations rendent une attaque par force brute coûteuse.',
    dependencies: 'Dépendances',
    dependenciesValue:
      'Audit npm et NuGet à chaque envoi : une faille haute ou critique arrête la chaîne. L’image est scannée avant publication, puis chaque semaine sur les couches de base que la production exécute ; les mises à jour sont automatisées.',
    dependenciesHint:
      'Une CVE est une faille publiée avec un identifiant public ; l’image est scannée avant publication.',
    browser: 'Navigateur',
    browserValue: 'Politique de sécurité du contenu, en-têtes de protection, origines déclarées.',
    browserHint:
      'La politique de sécurité du contenu liste les origines autorisées et bloque tout le reste.',
    sessions: 'Sessions',
    sessionsValue:
      'Clés de signature persistées en base, pour qu’un déploiement ne déconnecte personne.',
    sessionsHint:
      'Sans clés persistées, chaque déploiement changerait la signature des cookies et déconnecterait tout le monde.',
    abuse: 'Abus',
    abuseValue:
      '{{policies}} politiques de limitation de débit, une par famille de routes sensibles.',
    abuseHint:
      'La limitation plafonne le nombre d’appels par adresse sur les routes de connexion et d’écriture.',
    startup: 'Démarrage',
    startupValue:
      'Hors développement, le serveur refuse de démarrer sans liste d’origines autorisées ni adresse de base de données.',
    startupHint:
      'Mieux vaut une panne visible au démarrage qu’un service qui accepte n’importe quelle origine ou qui tourne sans persistance.',
    gdpr: 'RGPD',
    gdprValue:
      'Export et suppression de compte en autonomie, consentement avant tout script tiers.',
    gdprHint:
      'Export et suppression se déclenchent depuis la page de compte, sans passer par une demande écrite.',
    traces: 'Traces',
    tracesValue:
      'Journaux structurés et identifiant de requête, propagé jusqu’aux journaux et renvoyé dans chaque réponse d’erreur.',
    tracesHint:
      'L’utilisateur qui signale une erreur porte sans le savoir la clé qui retrouve sa trace exacte côté serveur.',
    audit: 'Journal d’audit',
    auditValue:
      'Chaque lecture d’un secret, d’une archive de sauvegarde ou de l’état de l’infrastructure est consignée, avec son auteur, dans un journal à part conservé 400 jours.',
    auditHint:
      'Les journaux ordinaires vivent trente jours : qui avait lu quel secret devenait illisible au bout d’un mois. Ce journal a son propre compartiment, en europe-west1, alimenté par un routage décrit en code.',
  },
  method: {
    title: 'Une exécution assistée, des décisions qui ne le sont pas',
    lead: 'Ce projet est développé avec un assistant IA. Le principe : je délègue l’exécution et je garde les décisions, à une exception près, une maintenance quotidienne au périmètre fermé et écrit ; et je rends la vérification automatique plutôt que déclarative.',
    productCaption:
      'Le brainstorming alimente le backlog, la roadmap le priorise. Chaque étape se mène en conversation avec un modèle frontière qui a lu la documentation et le code du dépôt avant de répondre.',
    featureCaption:
      'Le compte rendu fonctionnel fixe les cas à la marge, chacun devient un test avant le code, et aucune ligne n’est envoyée avant que j’aie testé la fonctionnalité moi-même. Ce que la production révèle repart ensuite vers le backlog produit.',
    bugCaption:
      'Le test précède le correctif. Sans lui, rien ne prouve que la cause a été traitée.',
    toolingCaption:
      'Les {{count}} procédures sont rappelées par leur nom : l’assistant recharge la marche à suivre au lieu que je la redécrive. Les {{project}} marquées du clap sont écrites dans ce dépôt, sous .claude/skills ; les {{external}} autres, au logo d’Anthropic, sont des extensions publiques installées sur mon poste et ne figurent pas dans le dépôt.',
    mcpNoteLead: 'Les outils branchés :',
    mcpNote:
      '{{tools}} connecteurs donnent à l’assistant une lecture directe de l’état réel, au lieu de ce que je lui en raconte. Ils servent à constater : aucun ne décide, aucun ne court-circuite les quatre points de validation ni la chaîne de contrôle.',
    reliabilityKicker: 'Fiabilité',
    reliabilityTitle: 'Des règles exécutables',
    reliabilityText:
      'Une règle qu’aucun script ne vérifie finit par être contournée, quel que soit l’auteur de la ligne.',
    reliabilityHint: 'Une convention non outillée dépend de la vigilance ; un script, non.',
    memoryKicker: 'Mémoire',
    memoryTitle: 'Les pièges sont versionnés',
    memoryText:
      'Chaque piège diagnostiqué une fois est consigné et rechargé. Le même problème ne se diagnostique pas deux fois.',
    memoryHint:
      'Les pièges sont écrits dans des fichiers versionnés que l’assistant relit à chaque session.',
    controlKicker: 'Contrôle',
    controlTitle: 'Quatre points de validation',
    controlText:
      'Cadrage, compte rendu fonctionnel, maquette, recette locale. Une fonctionnalité ne franchit aucune de ces étapes sans mon accord, et mon accord à la recette vaut feu vert pour la production.',
    controlHint:
      'Quatre moments où la machine s’arrête et attend une décision humaine avant de continuer.',
    arbitrationKicker: 'Arbitrage',
    arbitrationTitle: 'La chaîne, pas la confiance',
    arbitrationText:
      '{{jobs}} étapes automatisées séparent une ligne de la production, quelle que soit son origine.',
    arbitrationHint:
      'Le même passage obligé s’applique à une ligne écrite à la main et à une ligne générée.',
    autonomyTitle: 'Ce qui part sans moi',
    autonomyText:
      'Une passe de maintenance planifiée chaque jour (/auto-maintenance) corrige les failles publiées, fusionne les mises à jour mineures des dépendances et les petits correctifs prouvés par un test, déploie en recette puis en production, et revient en arrière seule si la production se dégrade.',
    autonomyHint:
      'Tout le reste m’attend : une montée majeure, une décision produit, l’authentification, l’infrastructure, le contrat d’API, une migration ou une suppression de données. Une issue marquée maintenance-freeze l’arrête net.',
  },
  choices: {
    title: 'Ce qui a été arbitré, et ce qui a été hérité',
    lead: 'Certaines de ces décisions ont été prises contre une alternative nommée. D’autres viennent de l’histoire du projet et sont gardées en connaissance de cause.',
    runtime: '.NET 10 côté serveur',
    runtimeValue:
      'Le serveur était en Node et Express jusqu’en mars 2026, puis réécrit en ASP.NET Core à contrat identique. Typage à la compilation, injection de dépendances native, xUnit.',
    runtimeHint:
      'Les routes et les charges utiles n’ont pas changé : dans le commit de migration, les seules lignes touchées côté front sont du reformatage, pas un appel.',
    runtimeTrade: 'Une réécriture complète du serveur, trois semaines après le premier commit.',
    hexagonal: 'Hexagonale, dans un seul projet .NET',
    hexagonalValue:
      'Domain, Application, Infrastructure et Controllers sont quatre dossiers d’un même projet, pas quatre projets qui se référencent. Le sens des dépendances n’est donc pas tenu par le compilateur, mais par des contrôles qui font échouer la construction.',
    hexagonalHint:
      'Le contrôle d’architecture lit les using de chaque fichier, y compris ceux que le SDK web importe sans qu’ils soient écrits, et refuse qu’une couche intérieure regarde vers l’extérieur ; un test d’architecture de la suite .NET vérifie la même règle sur les types compilés.',
    hexagonalTrade:
      'Un projet par couche aurait confié la règle au compilateur, au prix de quatre fichiers de projet et de leurs références pour un seul déployable : la vérification vit dans la chaîne plutôt que dans la forme de la solution.',
    database: 'MongoDB plutôt que PostgreSQL',
    databaseValue:
      'Le document d’une soirée est lu en bloc et sa forme change à chaque palier. Un moteur documentaire évite une migration de schéma par fonctionnalité.',
    databaseHint:
      'Les transactions multi-documents restent disponibles : le cluster tourne en replica set, condition nécessaire pour les ouvrir.',
    databaseTrade:
      'L’intégrité référentielle est portée par le code et par des index uniques, pas par le moteur.',
    persistence: 'Driver MongoDB plutôt qu’un ORM',
    persistenceValue:
      'L’API en Node passait par Mongoose ; la version .NET parle au driver directement. Chaque collection a sa classe de document, aux noms de champs explicites, et la conversion vers le domaine est écrite à la main.',
    persistenceHint:
      'Un ORM documentaire réintroduit un schéma là où le moteur n’en impose pas, et masque la requête réellement envoyée.',
    auth: 'Cookie de session plutôt que JWT',
    authValue:
      'Le navigateur reçoit un cookie signé, marqué HttpOnly et SameSite, jamais un jeton à ranger quelque part. Les clés de signature vivent en base.',
    authHint:
      'Un jeton gardé en mémoire ou en stockage local se lit depuis JavaScript ; un cookie HttpOnly ne se lit pas, ce qui retire une cible au vol de session.',
    authTrade:
      'Le serveur doit répondre sous le même domaine parent que le front, et chaque appel emporte le cookie.',
    front: 'React et Vite plutôt que Next.js',
    frontValue:
      'Une application entièrement cliente, livrée en fichiers statiques : aucun serveur de rendu à exploiter, à mettre à échelle ni à payer.',
    frontHint:
      'Le rendu serveur aurait ajouté une infrastructure à tenir pour un catalogue de pages publiques restreint : l’accueil, les vitrines de films, les profils, le dossier technique et les pages légales.',
    frontTrade:
      'Neuf pages publiques sont pré-rendues au build, HTML complet et métadonnées compris ; l’accueil et les profils, dynamiques, restent référencés par métadonnées et sitemap, et le serveur rend lui-même l’aperçu de partage d’une soirée, d’un recap ou d’un film.',
    styling: 'Modules CSS plutôt que Tailwind',
    stylingValue:
      'Des modules CSS et des jetons maison : espacements, tailles, couleurs et profondeurs forment une échelle fermée que le contrôle refuse de voir contournée.',
    stylingHint:
      'Le contrôle échoue sur une valeur écrite en dur, un z-index nu ou un point de rupture hors échelle. Il tourne avant chaque envoi et dans l’intégration continue.',
    hosting: 'Cloud Run plutôt que Kubernetes',
    hostingValue:
      'Un conteneur, une mise à l’échelle jusqu’à zéro, une facturation à la requête. Aucun système d’exploitation à tenir à jour.',
    hostingHint:
      'Kubernetes demandait un outillage disproportionné pour un service ; une machine virtuelle demandait un OS à patcher.',
    hostingTrade:
      'Aucun état en mémoire n’est fiable et aucun travail de fond ne peut vivre dans le processus. Les rappels sont déclenchés de l’extérieur, et le flux en direct d’une soirée relit la base plutôt que de passer d’une instance à l’autre.',
    oneCloud: 'Un seul fournisseur de cloud, depuis septembre 2026',
    oneCloudValue:
      'Le front est né sur AWS avant que le serveur ne parte sur Google Cloud ; il l’y a rejoint sur Firebase Hosting. Une console, un modèle de droits, une facture.',
    oneCloudHint:
      'Cloud Storage et Cloud CDN, l’équivalent direct de S3 et CloudFront, ont été écartés : leur règle de transfert coûte près de vingt dollars par mois avant le premier octet servi. Firebase Hosting sert les fichiers, les en-têtes et le renvoi de toute adresse vers l’application dans le palier gratuit.',
    oneCloudTrade:
      'Un hébergement moins programmable qu’un CDN : sans fonction devant le site, une adresse inconnue reçoit la page de l’application avec un statut 200 plutôt qu’une erreur 404, et l’aperçu de partage d’une soirée, d’un recap ou d’un film doit être relayé jusqu’au serveur.',
    mono: 'Monorepo pnpm et Turbo',
    monoValue:
      'Un dépôt, une chaîne de livraison, un seul tag de version pour les deux applications. Le contrat d’API et le client qui le consomme changent dans le même commit, donc une rupture ne compile pas au lieu de se découvrir en production.',
    monoHint:
      'Turbo met en cache les tâches par graphe de dépendances : seul ce qui a changé est reconstruit.',
    tradeLabel: 'Le prix',
  },
  feature: {
    title: 'Une fonctionnalité de bout en bout',
    lead: 'La synchronisation Letterboxd traverse toutes les couches : un navigateur, un service tiers sans API publique, un rapprochement de catalogue, une écriture. Et un cas où la machine refuse de décider seule.',
    caption:
      'Un seul chemin d’écriture, et un arbitrage renvoyé à l’utilisateur quand la correspondance n’est pas certaine.',
    trigger: 'Déclenchement',
    triggerValue:
      'Automatique à l’ouverture de l’application, avec un plafond serveur d’une fois par 24 heures. Une synchronisation demandée explicitement, à la connexion du compte ou par le bouton, passe outre ce plafond.',
    triggerHint:
      'Le plafond régule le déclenchement automatique, pas le geste volontaire de l’utilisateur ; c’est la limitation de débit de la route qui borne les appels répétés.',
    read: 'Lecture',
    readValue:
      'Letterboxd ne publie pas d’API. La watchlist publique est parcourue page par page, et une lecture incomplète annule toute la synchronisation.',
    readHint:
      'Si une page manque, appliquer le résultat viderait la liste de l’utilisateur : le code préfère ne rien écrire.',
    match: 'Rapprochement',
    matchValue:
      'Chaque titre est cherché dans TMDB avec une tolérance d’un an sur l’année, puis comparé au titre original comme au titre traduit du candidat, accents et casse retirés.',
    matchHint:
      'Jusqu’à cinq candidats sont examinés ; la correspondance n’est retenue que si exactement un titre est identique après normalisation.',
    align: 'Alignement',
    alignValue:
      'La synchronisation aligne les deux listes : elle ajoute les films absents et retire ceux qui ont quitté Letterboxd. La rejouer ne crée aucun doublon, l’index unique et le slug conservé font foi.',
    alignHint:
      'Le slug est gardé sur l’élément de watchlist : c’est lui qui permet à la synchronisation suivante de calculer un écart au lieu de tout ré-importer.',
    human: 'Arbitrage',
    humanValue:
      'Un titre ambigu remonte à l’utilisateur avec ses candidats au lieu d’être deviné. Rien n’est écrit tant qu’il n’a pas tranché.',
    humanHint:
      'Deux films au même titre, ou un titre traduit différemment : le code sait qu’il ne sait pas, et le dit.',
    tested: 'Tests',
    testedValue:
      'Le client tiers est doublé par un bouchon en test de bout en bout, sinon la suite dépendrait de la disponibilité d’un site externe.',
    testedHint:
      'Le bouchon a révélé un vrai défaut : le cache n’était pas invalidé après un arbitrage manuel.',
  },
  infra: {
    title: 'Où ça tourne, et ce qui a le droit de le changer',
    lead: 'Aucun déploiement ne part d’un poste : il se lance sur commande, et la chaîne fait le reste. Une image par commit, des secrets hors du dépôt, une recette que chaque livraison traverse, un retour arrière en une exécution, et une infrastructure décrite en code que seule une revue change.',
    caption:
      'Le front et le serveur vivent chez le même fournisseur, en europe-west1, reliés par une seule origine autorisée ; la recette est une seconde instance du même cadre, sous staging.movie-picker.fr.',
    smoke: 'Déploiement constaté',
    smokeValue:
      'Après chaque déploiement, la chaîne interroge les deux sondes de santé du serveur, charge le front sur son domaine public, et lit dans chaque réponse la version servie. Un service muet, ou une version qui n’est pas celle attendue, fait échouer le déploiement.',
    smokeHint:
      'Se terminer sans erreur ne prouve pas qu’un service répond, et une page qui répond peut être l’ancienne ; ces appels prouvent les deux.',
    image: 'Image',
    imageValue:
      'Une image Docker par commit, taguée par son empreinte Git et poussée dans un registre privé.',
    imageHint:
      'Le tag est le SHA du commit : une version en production est toujours rattachable à une ligne de code exacte.',
    secrets: 'Secrets',
    secretsValue:
      '{{secrets}} clés et chaînes de connexion vivent dans Secret Manager, injectées au déploiement, jamais dans une image ni dans le dépôt.',
    secretsHint:
      'Une origine manquante fait échouer le déploiement ; un secret optionnel absent se signale par un avertissement et désactive la fonctionnalité qui en dépend.',
    rollback: 'Retour arrière',
    rollbackValue:
      'Un déclenchement manuel bascule tout le trafic du serveur vers la révision précédente, déjà en ligne : aucune reconstruction, aucun redéploiement. Le front a le sien : l’hébergement garde chaque version publiée, et un déclenchement remet la précédente en service.',
    rollbackHint:
      'Les révisions restent disponibles chez l’hébergeur et les anciennes images dans le registre, purgées par sa politique de rétention pour qu’il ne gonfle pas. Le retour arrière vérifie lui aussi la version servie après coup : une page qui répond, la version retirée le fait aussi.',
    scheduler: 'Travail périodique',
    schedulerValue:
      'Aucune tâche de fond ne vit dans le processus. Un planificateur externe appelle le serveur toutes les 30 minutes pour les rappels de soirée, toutes les cinq heures pour recharger le catalogue de l’accueil, et une fois par jour pour faire naître l’occurrence suivante des soirées récurrentes, retirer le film gagnant de la liste à voir des participants une fois la soirée finie, et relancer ceux qui n’ont pas encore noté le film de la veille, sur des routes protégées par jeton.',
    schedulerHint:
      'Les cinq jobs sont décrits en Terraform avec le reste de la production, et retentent trois fois un appel tombé sur un démarrage à froid ou une erreur ; une tentative en échec remonte en alerte. La recette n’en a aucun.',
    origins: 'Origines',
    originsValue:
      'Le serveur n’accepte que les origines déclarées. Le déploiement échoue si la liste n’est pas renseignée.',
    originsHint:
      'La liste est une variable de dépôt, contrôlée avant l’appel de déploiement, pas une valeur par défaut permissive.',
    staging: 'Recette avant production',
    stagingValue:
      'Chaque commit part d’abord sur staging.movie-picker.fr, une seconde instance du site et du serveur avec sa propre base et ses propres clients de connexion. La production refuse de partir tant que la recette ne sert pas exactement ce commit, et reprend l’image que la recette exécute sans la reconstruire.',
    stagingHint:
      'La recette n’est pas indexée par les moteurs de recherche, n’a pas de sauvegarde et une seule sonde, sur son serveur, et tourne dans le même projet sous ses propres identités.',
    iac: 'Infrastructure décrite',
    iacValue:
      'Registre, secrets, services, sites, identités, fédération, jobs planifiés, alertes et journaux d’audit sont décrits en Terraform, avec un état distant versionné et verrouillé. Un changement se planifie sur sa pull request, et ne s’applique sur master qu’après l’accord d’un relecteur, quand il change une ressource.',
    iacHint:
      'La production a été importée, jamais recréée : le plan est vide tant que le code et la réalité coïncident. Chaque lundi, le même plan rejoué en lecture seule passe au rouge si l’infrastructure a bougé hors du dépôt : une dérive se lit en revue plutôt qu’en incident.',
    identities: 'Identités sans clé',
    identitiesValue:
      'Aucune clé de compte de service n’existe. Les chaînes de déploiement et d’infrastructure échangent le jeton de GitHub contre une identité par environnement, et chaque identité n’a que les droits des commandes qu’elle joue, liés à la ressource qu’elles touchent partout où l’hébergeur sait les borner.',
    identitiesHint:
      'Le serveur tourne sous une identité qui ne sait que lire ses secrets : compromis, il ne pourrait ni se redéployer, ni lire une clé qu’il n’utilise pas.',
    legacy: 'Ancienne adresse',
    legacyValue:
      'L’ancienne adresse du site, web.movie-picker.fr, vit sur un second site d’hébergement qui ne sert qu’un service worker de départ et redirige tout le reste vers www, page demandée comprise.',
    legacyHint:
      'Une redirection ne met jamais à jour un service worker déjà installé, le navigateur refusant de la suivre pour ce fichier : les visiteurs de l’ancienne adresse auraient gardé l’ancienne coquille en cache. Ce dernier worker efface ses caches, envoie chaque onglet ouvert vers la nouvelle adresse, puis l’application installée propose sa réinstallation.',
  },
  quality: {
    title: 'Ce qui est mesuré, et le seuil qui fait échouer',
    lead: 'Une métrique sans seuil est une décoration. Les quatre premières arrêtent une livraison ; les trois dernières racontent ce qui se passe une fois en ligne.',
    blockingHeading: 'Seuils bloquants',
    informativeHeading: 'Ce qui est observé en production',
    coverage: 'Couverture de tests',
    coverageValue:
      '{{lines}} % de lignes, {{functions}} % de fonctions, {{branches}} % de branches côté front. Côté serveur, {{apiLines}} % de lignes sur la suite unitaire et {{mongoLines}} % sur les seuls adaptateurs Mongo. En dessous, la suite échoue.',
    coverageHint:
      'Les seuils sont montés au fil des paliers ; ils ne descendent jamais, c’est ce qui les rend utiles.',
    lighthouse: 'Lighthouse',
    lighthouseValue:
      '{{pages}} pages auditées à chaque mise en recette, avec des minimums de {{perf}} en performance, {{a11y}} en accessibilité, {{bp}} en bonnes pratiques et {{seo}} en référencement ; la production ne part que si la recette a servi ce commit, donc si ce contrôle l’a laissé passer.',
    lighthouseHint:
      'Chaque page est mesurée cinq fois et c’est la médiane qui est retenue, pour lisser la variance du runner. Plus aucune page n’a de plancher à elle depuis que l’état déconnecté d’une route protégée se rend depuis la coquille.',
    axe: 'Accessibilité automatisée',
    axeValue:
      '{{views}} vues passées à axe-core pendant la suite de tests. Une violation fait échouer le test, pas un rapport.',
    axeHint:
      'axe rejoue les règles WCAG sur le rendu réel de chaque vue, y compris l’écran d’erreur.',

    sonar: 'SonarCloud',
    sonarValue:
      'Analyse à chaque envoi, couverture ingérée depuis la CI. La chaîne attend le verdict du portail qualité, puis exige sur toute la branche zéro problème ouvert, la note A partout et aucune duplication.',
    sonarHint:
      'Les deux déploiements dépendent de ce job : un portail rouge arrête la livraison, il ne se contente pas de l’annoter.',
    monitoring: 'Cloud Monitoring',
    monitoringValue:
      'Quatre sondes interrogent le service de l’extérieur, depuis trois continents, et douze politiques d’alerte préviennent par courriel : service, base ou recette injoignables, erreurs serveur, latence dégradée, passe planifiée en échec, sauvegarde en retard, nouveau compte créé, compte bloqué par la limitation de débit, stockage des photos de profil ou des bannières plein.',
    monitoringHint:
      'Les sondes visent /health, /health/ready et la racine du front, plus /health de la recette. Les seuils sont posés au-dessus du bruit mesuré pour qu’une alerte reste crédible, et un incident se referme seul après trente minutes de retour à la normale. Sondes, politiques, tableau de bord et leur documentation sont décrits en code.',
    sentry: 'Sentry',
    sentryValue:
      'Erreurs du navigateur et du serveur, rattachées à la version déployée par le SHA du commit.',
    sentryHint:
      'Actif en permanence en production, sans donnée personnelle : c’est de la surveillance de service, pas de la mesure d’audience.',
    posthog: 'PostHog',
    posthogValue:
      'Événements produit et Web Vitals mesurés chez de vrais visiteurs, uniquement après consentement explicite.',
    posthogHint:
      'Les événements émis avant le choix de consentement sont perdus, et c’est le comportement voulu.',
    noteLead: 'Le contrôle d’architecture',
    note: 'est un script maison d’environ {{lines}} lignes, un module par famille de règles, chaque règle avec un cas qui doit échouer et un qui doit passer. Joué avant chaque push et en intégration continue, il fait échouer la construction sur six familles de fautes que les linters courants ne couvrent pas tels quels :',
    ruleComment: 'un commentaire hors directive fonctionnelle',
    ruleCommentHint:
      'Rejette // et /* */, sauf les directives comme @ts-expect-error, eslint-disable ou un shebang.',
    ruleLiteral: 'une valeur littérale en CSS',
    ruleLiteralHint:
      'Rejette un espacement ou une couleur écrits en dur dans un module CSS au lieu du jeton correspondant.',
    ruleBreakpoint: 'un point de rupture hors échelle',
    ruleBreakpointHint:
      'Seule une liste fermée de largeurs est admise ; toute autre valeur fait échouer la construction.',
    ruleImport: 'un import interdit entre couches',
    ruleImportHint:
      'Rejette un import du socle partagé vers un domaine, une dépendance entre domaines absente de leur table, un domaine qui remonte vers l’assemblage des pages, ou du métier vers la base et le web, using implicites compris.',
    ruleCycle: 'un cycle d’imports',
    ruleCycleHint:
      'Rejette deux modules qui finissent par s’importer l’un l’autre, directement, par un détour ou par un chargement différé.',
    ruleWriteSeq: 'une écriture qui ne prévient pas la soirée',
    ruleWriteSeqHint:
      'Rejette un cas d’usage qui écrit un film, un vote, un participant ou une note sans faire avancer le compteur de la soirée : sans lui, ni le cache HTTP ni le flux en direct ne verraient le changement.',
  },
  diagram: {
    architectureTitle:
      'Navigateur, CDN, API sur Cloud Run, MongoDB Atlas, services appelés par le serveur et services qui l’appellent',
    browser: 'Navigateur',
    browserPwa: 'PWA installable',
    browserWorker: 'Service Worker',
    assets: 'assets',
    cdn: 'Firebase Hosting',
    cdnBundle: 'bundle React statique',
    cdnFallback: 'repli vers l’application',
    api: 'API .NET 10',
    apiHost: 'Cloud Run, image Docker',
    apiEndpoints: '{{endpoints}} routes HTTP',
    database: 'MongoDB Atlas',
    databaseReplica: 'replica set',
    databaseTransactions: 'transactions',
    externalServices: 'APPELÉS PAR L’API',
    outboundCalls: 'appels sortants',
    inboundCalls: 'APPELLENT L’API',
    layersTitle: 'Les quatre couches de l’API et le sens des dépendances',
    controllers: 'CONTROLLERS',
    controllersSub: '{{controllers}} contrôleurs, validation, codes HTTP',
    infrastructure: 'INFRASTRUCTURE',
    infrastructureSub: 'Mongo, TMDB, Letterboxd, push, e-mail',
    application: 'APPLICATION',
    applicationSub: '{{useCases}} cas d’usage, {{ports}} ports',
    domainLayer: 'DOMAIN',
    domainLayerSub: 'entités, règles, aucune dépendance',
    inwardLine1: 'Les dépendances',
    inwardLine2: 'ne pointent que',
    inwardLine3: 'vers l’intérieur.',
    inwardNote1: 'Un import interdit',
    inwardNote2: 'fait échouer la CI.',
    contractTitle:
      'Du code serveur au contrat, du contrat aux types du front, et le test qui casse la CI',
    contractApi: 'API .NET',
    contractApiSub: 'contrôleurs et DTO',
    contractFile: 'openapi-v1.json',
    contractFileSub: 'export automatique',
    contractTypes: 'Schéma généré',
    contractTypesSub: 'openapiSchema.ts',
    contractTest: 'Test de contrat',
    contractTestSub1: 'un type du front lit-il',
    contractTestSub2: 'un champ inexistant ?',
    contractFail: 'Si oui, la CI échoue',
    contractDrift: 'Une vérification régénère les types et échoue s’ils ont dérivé.',
    testsPyramidTitle: 'Pyramide de tests : unitaires, intégration, end to end',
    testsE2e: '{{count}} tests, {{files}} fichiers',
    testsE2eLabel: 'END TO END',
    testsIntegration: '{{count}} tests, vraie MongoDB en replica set',
    testsIntegrationLabel: 'INTÉGRATION',
    testsUnit: '{{total}} tests : {{web}} interface, {{api}} serveur',
    testsUnitLabel: 'UNITAIRE',
    ciTitle:
      'Les contrôles joués à chaque push, puis la chaîne de déploiement lancée sur commande, recette puis production',
    ciZoneGates: 'À CHAQUE PUSH ET PULL REQUEST',
    ciZoneDeploy: 'SUR COMMANDE, RECETTE PUIS PRODUCTION',
    ciTrigger: 'push / PR',
    ciChanges: 'changes',
    ciScopeApi: 'serveur touché',
    ciScopeWeb: 'front touché',
    ciScopeEither: 'l’un des deux',
    ciScopeInfra: 'Terraform touché',
    ciScopeAlways: 'sans filtre',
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
    ciSonarSub: 'portail qualité',
    ciVerdict: 'CI du commit verte',
    ciManual: 'sur commande',
    ciManualSub: 'recette, puis prod',
    ciVerify: 'verify ci',
    ciVerifySub1: 'moitié seule refusée',
    ciVerifySub2: 'prod : la recette',
    ciVerifySub3: 'sert déjà ce commit',
    ciLighthouse: 'lighthouse',
    ciLighthouseSub: 'recette seulement',
    ciBuildFront: 'build front',
    ciBuildFrontSub: 'sans identité cloud',
    ciDeployFront: 'deploy front',
    ciDeployFrontSub: 'version relue',
    ciDocker: 'image API',
    ciDockerSub1: 'poussée en recette',
    ciDockerSub2: 'reprise en prod',
    ciDeployApi: 'deploy api',
    ciDeployApiSub: 'sondes, puis trafic',
    ciGuard1: 'deploy',
    ciGuard2: 'guard',
    ciGuardSub: 'cibles parties',
    featureFlowTitle: 'Flot de développement en quatre phases, du besoin au déploiement',
    featureFlowLabel: 'FLOT DE DÉVELOPPEMENT',
    frontierModel: 'conversation avec un modèle frontière',
    frontierModelSub: 'il lit la doc et le code avant de répondre',
    phaseSpec: 'spécification',
    phaseBuild: 'implémentation',
    phaseReview: 'revue',
    phaseShip: 'livraison',
    skillStrategyWhen: 'avant d’écrire les tests',
    devNeed: 'feature de la roadmap',
    devScoping: 'cadrage fonctionnel',
    devFunctionalSpec: 'compte rendu fonctionnel',
    devMockup: 'maquette si besoin UI',
    devTestPlan: 'plan de tests',
    devTdd: 'développement en TDD',
    devBrowserCheck: 'contrôle en navigateur',
    devLocalCheck: 'recette locale',
    devReview: 'code review, sécurité',
    devFixes: 'corrections',
    devRoadmap: 'roadmap mise à jour',
    devPrePush: 'check:static au push',
    devPush: 'version, push sur master',
    devCi: 'CI, {{jobs}} étapes',
    devMerge: 'recette le jour même',
    devDeploy: 'prod, tag et release',
    devSignals: 'monitoring',
    devSignalsSub: 'Sentry, PostHog',
    flowBrainstorm: 'brainstorming',
    flowBrainstormSub: 'alimente le backlog',
    flowRoadmap: 'roadmap',
    flowRoadmapSub: 'priorisation',
    flowSignals: 'monitoring et retours terrain',
    flowSignalsSub: 'Sentry, PostHog, GitHub Issues',
    flowLoopProduct: 'les signaux réels réalimentent le backlog produit',
    flowHandoff: 'un besoin priorisé part ensuite dans le flot de développement',
    productFlowTitle:
      'Flot produit : les signaux de production alimentent le brainstorming, qui alimente la roadmap',
    productFlowLabel: 'FLOT PRODUIT',
    flowNoteDev:
      'Les quatre étapes encadrées attendent ma relecture et mon accord avant de continuer.',
    toolingTitle: 'Procédures nommées et connecteurs de lecture branchés sur l’assistant.',
    skillsLabel: 'PROCÉDURES OUTILLÉES, RAPPELÉES PAR LEUR NOM',
    skillFlowWhen: 'le flot entier, du scope au push',
    skillCritiqueWhen: 'sur la maquette',
    skillVerifyWhen: 'à chaque recette locale',
    skillReviewWhen: 'après la recette, avant le push',
    skillSimplifyWhen: 'après la code review',
    skillSecurityWhen: 'auth, droits, nouvel endpoint',
    skillDeployWhen: 'à la mise en production',
    skillMaintenanceWhen: 'passe hebdomadaire',
    skillAutoMaintenanceWhen: 'chaque jour, sans mon accord',
    mcpLabel: 'OUTILS BRANCHÉS SUR L’ASSISTANT (MCP ET LIGNE DE COMMANDE)',
    mcpAssistant: 'assistant',
    mcpGithub: 'PR et CI',
    mcpGcp: 'journaux',
    mcpSonar: 'qualité',
    mcpSentry: 'erreurs',
    mcpPosthog: 'usage',
    mcpMongo: 'base dev',
    mcpResend: 'e-mails',
    frontGraphTitle:
      'Graphe d’imports du front : {{count}} domaines qui pointent tous vers le socle partagé',
    frontGraphLabel: 'GRAPHE D’IMPORTS DU FRONT',
    stackLabel: 'SOCLE TECHNIQUE',
    domainAuth: 'auth',
    domainEvents: 'soirées',
    domainMovies: 'films',
    domainLibrary: 'bibliothèque',
    domainNotifications: 'notifications',
    domainProfiles: 'profils',
    domainLetterboxd: 'Letterboxd',
    domainPopcorn: 'mini-jeu',
    domainGroups: 'groupes',
    sharedCore: 'shared/ : {{components}} composants, hooks, client HTTP',
    sharedCoreSub: 'ne connaît aucune feature',
    frontGraphNote:
      'Le socle est une feuille du graphe : aucune flèche n’en repart. Un cycle fait échouer la CI.',
    unitOfWorkTitle:
      'Suppression de compte : douze collections écrites dans une transaction, validées ou annulées ensemble',
    unitOfWorkLabel: 'UNITÉ DE TRAVAIL',
    unitOfWorkEnvelope: 'IUnitOfWork.ExecuteAsync',
    unitOfWorkCollections: 'douze collections touchées',
    unitOfWorkCommit: 'commit',
    unitOfWorkCommitSub: 'les douze écritures',
    unitOfWorkRollback: 'rollback',
    unitOfWorkRollbackSub: 'aucune des douze',
    unitOfWorkNote:
      'Transaction MongoDB en production, verrou en mémoire dans les tests unitaires : le même code des deux côtés.',
    bugFlowTitle: 'Traitement d’une anomalie, du signalement à la non-régression',
    bugFlowLabel: 'FLOT D’UNE ANOMALIE',
    bugReproduce: 'reproduire',
    bugFailingTest: 'test qui échoue',
    bugFailingTestSub: 'avant tout correctif',
    bugFix: 'corriger',
    bugGreen: 'test au vert',
    bugNote: 'note',
    bugNoteSub: 'au dépôt',
    dataModelTitle:
      'Modèle de données : les collections du cœur métier et les index uniques qui les tiennent',
    collectionUsers: 'users',
    collectionUsersField1: 'email unique',
    collectionUsersField2: 'handle unique',
    collectionUsersField3: 'identités OAuth',
    collectionWatchlist: 'watchlist',
    collectionWatchlistField1: 'user + film + type',
    collectionWatchlistField2: 'unique',
    collectionFollows: 'follows',
    collectionFollowsField1: 'suiveur + suivi',
    collectionFollowsField2: 'unique',
    collectionNotifications: 'user_notifications',
    collectionNotificationsField1: 'user + date',
    collectionNotificationsField2: 'expire à 90 jours',
    collectionParticipants: 'participants',
    collectionParticipantsField1: 'soirée + user',
    collectionParticipantsField2: 'pseudo unique',
    collectionEvents: 'events',
    collectionEventsField1: 'slug unique',
    collectionEventsField2: 'réglages de soirée',
    collectionMovies: 'movies',
    collectionMoviesField1: 'soirée + film TMDB',
    collectionMoviesField2: 'unique',
    collectionVotes: 'votes',
    collectionVotesField1: 'soirée + film + votant',
    collectionVotesField2: 'un vote chacun',
    collectionSeenMarks: 'seen_marks',
    collectionSeenMarksField1: 'soirée + film + votant',
    collectionSeenMarksField2: 'une marque chacun',
    dataModelNote:
      '{{collections}} collections au total, {{indexes}} index déclarés au démarrage, dont {{ttl}} à expiration automatique.',
    letterboxdTitle:
      'Synchronisation Letterboxd : du clic à l’écriture, avec le retour vers l’utilisateur quand le titre est ambigu',
    lbxLanebrowser: 'navigateur',
    lbxLaneapi: 'serveur',
    lbxLaneoutside: 'extérieur',
    lbxLanestore: 'base',
    lbxOpen: 'ouverture',
    lbxOpenSub: 'une fois par session',
    lbxGuard: 'plafond',
    lbxGuardSub: '1 par 24 h, auto',
    lbxScrape: 'lecture publique',
    lbxScrapeSub: 'pas d’API, {{rows}} max',
    lbxMatch: 'rapprochement',
    lbxMatchSub: 'TMDB, année ± 1 an',
    lbxDiff: 'écarts',
    lbxDiffSub: 'ajouts et retraits',
    lbxWrite: 'écriture',
    lbxWriteSub: 'jamais de doublon',
    lbxAmbiguous: 'arbitrage',
    lbxAmbiguousSub: 'l’utilisateur tranche',
    lbxNote:
      'Une lecture incomplète annule toute la synchronisation : mieux vaut ne rien écrire que vider une liste.',
    infraTitle: 'Infrastructure : le front et le serveur sur Google Cloud, la base managée à part',
    infraZoneGcp: 'Google Cloud, europe-west1',
    infraMonitoring: 'Cloud Monitoring',
    infraMonitoringSub: 'sondes front et API',
    infraMonitoringDetail: 'douze alertes actives',
    infraHosting: 'Firebase Hosting',
    infraHostingSub: 'www.movie-picker.fr',
    infraHostingDetail: 'TLS géré, en-têtes',
    infraSecrets: 'Secret Manager',
    infraSecretsSub: 'clés et connexions',
    infraSecretsDetail: 'injectés au déploiement',
    infraRun: 'Cloud Run',
    infraRunSub: 'conteneur, échelle à zéro',
    infraRunDetail: 'origines vérifiées',
    infraRegistry: 'Artifact Registry',
    infraRegistrySub: 'une image par commit',
    infraRegistryDetail: 'taguée par SHA, purgée',
    infraScheduler: 'Cloud Scheduler',
    infraSchedulerSub: 'cinq passes planifiées',
    infraSchedulerDetail: 'jeton OIDC, 3 essais',
    infraAtlas: 'MongoDB Atlas',
    infraAtlasSub: 'replica set managé',
    infraAtlasDetail: 'transactions disponibles',
    infraSentry: 'Sentry',
    infraSentrySub: 'erreurs front et serveur',
    infraSentryDetail: 'région européenne',
    infraGap:
      'Tout le cadre est décrit en Terraform, identités, alertes et journaux d’audit compris ; un changement passe par une revue.',
    infraNote:
      'Le pointillé n’est pas un chemin réseau : le navigateur appelle le serveur directement.',
    infraNoteOrigin: 'L’origine du front est la seule que le serveur accepte.',
    requestPathTitle:
      'Le trajet d’une requête à travers les quatre couches, et le sens des dépendances',
    requestPathLabel: 'POST /api/v1/events/{slug}/movies',
    requestLayerEdge: 'entrée',
    requestLayerControllers: 'Controllers',
    requestLayerApplication: 'Application',
    requestLayerDomain: 'Domain',
    requestLayerInfrastructure: 'Infrastructure',
    requestMiddleware: 'pipeline HTTP',
    requestMiddleware1: 'origine autorisée',
    requestMiddleware2: 'session et identité',
    requestMiddleware3: 'limitation de débit',
    requestController: 'contrôleur',
    requestController1: 'route et cas d’usage',
    requestController2: 'valide la forme',
    requestController3: 'aucune règle métier',
    requestHandler: 'cas d’usage',
    requestHandler1: 'orchestre le cas',
    requestHandler2: 'ouvre la transaction',
    requestHandler3: 'ports uniquement',
    requestDomain: 'règles métier',
    requestDomain1: 'entités et règles',
    requestDomain2: 'zéro dépendance',
    requestDomain3: 'testable sans rien',
    requestRepository: 'adaptateur',
    requestRepository1: 'implémente un port',
    requestRepository2: 'parle à MongoDB',
    requestRepository3: 'doublé en mémoire',
    requestPorts: 'les ports',
    requestPortsSub: '{{ports}} interfaces dans Application, {{useCases}} cas d’usage derrière.',
    requestPathNote:
      'Une flèche ne pointe jamais vers l’extérieur : le contrôle d’architecture fait échouer la construction si elle le fait.',
  },
};

export type TechStrings = DeepStringify<typeof techFr>;
