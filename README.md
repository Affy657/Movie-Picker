<p align="center">
  <img src="apps/web/public/og-image.png" alt="Movie Picker" width="640">
</p>

<h1 align="center">Movie Picker</h1>

<p align="center">
  Choisir un film à plusieurs sans y passer la soirée.<br>
  <a href="https://www.movie-picker.fr/decouvrir"><strong>Voir l’application</strong></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://www.movie-picker.fr/tech"><strong>Lire le dossier technique</strong></a>
</p>

<p align="center">
  <a href="https://github.com/Affy657/Movie-Picker/actions/workflows/ci-cd.yml"><img
    src="https://github.com/Affy657/Movie-Picker/actions/workflows/ci-cd.yml/badge.svg?branch=master&event=push"
    alt="CI"></a>
  <a href="https://sonarcloud.io/summary/new_code?id=Affy657_Movie-Picker"><img
    src="https://sonarcloud.io/api/project_badges/measure?project=Affy657_Movie-Picker&metric=alert_status"
    alt="Quality Gate SonarCloud"></a>
  <a href="https://sonarcloud.io/summary/new_code?id=Affy657_Movie-Picker"><img
    src="https://sonarcloud.io/api/project_badges/measure?project=Affy657_Movie-Picker&metric=sqale_rating"
    alt="Maintenabilité SonarCloud"></a>
  <a href="https://github.com/Affy657/Movie-Picker/releases"><img
    src="https://img.shields.io/github/v/release/Affy657/Movie-Picker?label=version"
    alt="Dernière version publiée"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/Affy657/Movie-Picker"><img
    src="https://api.scorecard.dev/projects/github.com/Affy657/Movie-Picker/badge"
    alt="OpenSSF Scorecard"></a>
</p>

<p align="center">
  <img src="docs/screenshots/demo.webp"
    alt="Movie Picker en vidéo : une soirée créée et son lien copié, la pioche filtrée qui propose le premier film, les amis qui arrivent un à un, une invitée qui la rejoint sans compte sur son iPhone, les propositions, les votes et les réactions, la roue qui tire le film, le logo de la plateforme qui ouvre le film, la note après la séance, puis le tour de l'application : l'accueil, la fiche d'un film, les listes, le sondage de dates et l'historique d'un groupe d'amis, les réglages d'une soirée, l'alerte d'arrivée en streaming, le profil, les thèmes et couleurs, le mini-jeu Pop-corn, le dossier technique et l'application sur téléphone"
    width="880"><br>
  <sub>Une soirée de la création à la note du film, puis le tour de l’application.</sub>
</p>

## L’auteur

**Adrien Morand**, développeur backend .NET / C# à Bordeaux, **en recherche d’un CDI**.
Movie Picker est mon projet personnel, conçu, développé et exploité seul, en production depuis
2026. Mon groupe d’amis s’en sert presque chaque semaine depuis avril : plus de 40 soirées à ce
jour.

| 13 600 tests | 94 % de couverture exigée | 193 versions en production | 0 issue SonarCloud |
| :---: | :---: | :---: | :---: |

Ce qu’il montre de mon travail :

- une API ASP.NET Core sur .NET 10 en architecture hexagonale, un projet par couche : une dépendance
  interdite ne compile pas. Elle est testée contre une vraie MongoDB ;
- une chaîne de livraison complète : CI aux portes bloquantes, recette puis production sur Google
  Cloud, infrastructure en Terraform, identités sans clé, retour arrière exercé ;
- l’exploitation d’un service réel : sauvegardes vérifiées, alertes, Sentry, mesures d’usage ;
- un front React et TypeScript tenu aux mêmes exigences (design system, accessibilité, iPhone).

[Dossier technique](https://www.movie-picker.fr/tech)
&nbsp;&nbsp;&nbsp;
[Décisions d’architecture](docs/adr/README.md)
&nbsp;&nbsp;&nbsp;
[LinkedIn](https://www.linkedin.com/in/adrien-morand/)

### Par où lire le code

| Fichier | Ce qu’il montre |
| --- | --- |
| [`JoinEventHandler.cs`](apps/api-dotnet/MoviePicker.Api.Application/UseCases/JoinEvent/JoinEventHandler.cs) | Un cas d’usage complet : transaction, plafond de participants, conflit de pseudo rejoué hors transaction |
| [`HostedEvent.cs`](apps/api-dotnet/MoviePicker.Api.Application/UseCases/Shared/HostedEvent.cs) | Une règle métier écrite à un seul endroit : qui peut agir en hôte, et sur quelle soirée |
| [`LayerDependencyTests.cs`](apps/api-dotnet/MoviePicker.Api.Tests/Architecture/LayerDependencyTests.cs) | Ce que le compilateur ne voit pas des couches : un contrôleur qui touche à la base, un type rangé dans le mauvais projet |
| [`EventCapacityRaceTests.cs`](apps/api-dotnet/MoviePicker.Api.IntegrationTests/EventCapacityRaceTests.cs) | Inscriptions, propositions et votes simultanés qui ne dépassent jamais leur plafond, rejoués contre une vraie MongoDB |
| [`deploy.yml`](.github/workflows/deploy.yml) | La mise en production : recette d’abord, révision sans trafic, sondes, puis promotion |

### In English

Movie Picker is a web app to pick a film as a group: create a movie night, share the link,
everyone suggests and votes, the wheel decides. My group of friends has used it almost every
week since April. It is the personal project of Adrien Morand, a backend .NET / C# developer
based in Bordeaux, France, looking for a permanent position. Under the
hood: an ASP.NET Core API on .NET 10 with a hexagonal architecture, one project per layer, MongoDB
Atlas, a React and TypeScript front end, Google Cloud (Cloud Run, Firebase Hosting) described in
Terraform, and a CI/CD chain with blocking quality gates (SonarCloud, coverage thresholds,
integration tests on a real MongoDB, end-to-end tests). The app and its technical write-up are in
French; the app also has an English version, chosen in the footer.

## Le produit

On crée une soirée, on partage le lien, chacun propose des films et vote, la roue tranche.

1. **Créer une soirée** (titre, date, heure) et récupérer son lien de partage.
2. **Rejoindre** depuis ce lien, avec un compte.
3. **Proposer des films** via la recherche TMDB (affiches, métadonnées, disponibilité en streaming).
4. **Voter** pour ou contre, et signaler un film déjà vu.
5. **Lancer la roue**, en tirage strictement aléatoire ou pondéré par les votes, au choix de l’hôte.
6. **Couronner** un ou plusieurs films, jusqu’à dix selon le réglage de l’hôte : chaque tirage en ajoute un au palmarès.

<img src="docs/screenshots/01-accueil.png" alt="Page d’accueil : la prochaine soirée, son film et les rangées de films">

*Ce qu’on peut regarder ce soir.*

<img src="docs/screenshots/02-soiree.png" alt="Une soirée : films proposés par quatre amis, votes et participants">

*Une soirée : chacun propose ses films, tout le monde vote.*

<img src="docs/screenshots/03-roue.png" alt="La roue du tirage en train de tourner, une part par film">

*La roue, pondérée par les votes : la taille de chaque part suit les votes.*

<img src="docs/screenshots/04-tirage.png" alt="Résultat du tirage de la roue">

*La roue tranche.*

Captures prises sur l’application lancée en local, par
[`scripts/capture-screenshots.mjs`](scripts/capture-screenshots.mjs).

Autour de ce parcours :

- **Soirées** : récurrence au rythme choisi, modèles réutilisables, limite de votes par
  participant, export calendrier `.ics`, page qui réunit les films de toutes ses soirées.
- **Groupes d’amis** : une soirée créée pour un groupe prévient ses membres sans lien à envoyer ;
  chaque groupe a sa page, ses chiffres et un classement de ses membres sur la stat de son choix.
- **Listes** : plusieurs listes par compte, partagées avec d’autres membres ou rendues publiques,
  films vus, films proposés et propositions gagnantes, notes sur 5 ou sur 10, import Letterboxd.
- **Recherche** : une loupe dans la barre de navigation cherche à la fois films et séries,
  membres, soirées, groupes, listes et sagas.
- **Exploration** : page d’accueil avec rangées personnalisées, 120 sagas, sélections thématiques
  et ce qui passe ce soir en streaming.
- **Social** : profils publics `/u/:handle` avec bannière et statistiques expliquées, suivi entre
  comptes, notifications push et in-app.
- **Confort** : thème clair ou sombre, couleur d’accent, installation en PWA, navigation clavier
  testée, axe sur 29 vues et états de l’application.
- **RGPD** : export et suppression de compte.

## La stack

| Couche | Technologies |
| --- | --- |
| Front | React 19, TypeScript, Vite, TanStack Query, React Router, PWA via Workbox. Build statique sur Firebase Hosting |
| API | ASP.NET Core sur .NET 10, architecture hexagonale, conteneur sur Cloud Run déployé par digest |
| Données | MongoDB Atlas, transactions par `IUnitOfWork`, migrations versionnées en base |
| Services | TMDB (films et affiches, proxifiées par l’API), Resend (mails), Sentry, PostHog |
| Outillage | pnpm et Turbo, Aspire (environnement local), Vitest, xUnit, NetArchTest, Playwright, Stryker.NET, SonarCloud, Lighthouse, Trivy |

```mermaid
flowchart LR
  Browser[Navigateur ou PWA]
  subgraph gcp [GCP]
    FH[Firebase Hosting, front statique]
    AR[Artifact Registry] -.-> CR[Cloud Run, API .NET]
  end
  Browser --> FH
  Browser --> CR
  CR --> Mongo[(MongoDB Atlas)]
  CR --> TMDB[API TMDB]
  CR --> Resend[Resend]
```

L’API expose `/api/v1`. Son contrat OpenAPI décrit le JSON qu’elle écrit vraiment (propriétés
requises, enveloppe d’erreur, énumérations, résumé de chaque route, routes qui demandent le cookie de
session). La documentation tirée de ce contrat est en ligne :
[www.movie-picker.fr/tech/api](https://www.movie-picker.fr/tech/api).
`pnpm run openapi:export` l’écrit dans `artifacts/openapi-v1.json`, ignoré par git, et chaque run
de CI le joint en artefact `openapi-v1`. Sont versionnés la copie compacte que sert cette
documentation (`apps/web/public/openapi-v1.json`) et les types TypeScript que le front en tire (`apps/web/src/shared/api/generated/openapiSchema.ts`) : la liste des routes qu’il
peut appeler, le type de ses réponses et celui des réponses simulées de ses tests. Une route retirée
côté API casse donc la compilation du front, et `check:contract-compat` refuse qu’une route ou un
champ de réponse disparaisse d’une version à la suivante. L’authentification passe par cookie de
session, et les actions d’hôte sont réservées au compte qui a créé la soirée et à ses co-hôtes.

> **Le dossier technique du projet est publié en ligne, sur
> [www.movie-picker.fr/tech](https://www.movie-picker.fr/tech).** Technologies, architecture, six
> points techniques avec leur schéma et leurs liens vers le code (écritures concurrentes, architecture
> hexagonale vérifiée, contrat OpenAPI typé, suppression de compte transactionnelle, chaîne de
> livraison, développement assisté par agents IA), sécurité, exploitation, seuils bloquants et choix
> techniques. Ce README en est la version courte.

## Travailler avec un agent IA

Ce dépôt est développé avec Claude Code, un agent IA, et l’historique le montre : la plupart des
commits portent sa co-signature, et les branches `claude/...` sont les siennes. Le partage est
simple : je décide du produit, de l’architecture, de ce qui est accepté et de ce qui part en
production ; l’agent exécute, sous des règles écrites. [`AGENTS.md`](AGENTS.md) porte les règles
générales, [`.claude/rules/`](.claude/rules/) celles de chaque zone du code, et chacune qui peut l’être est vérifiée par une porte automatique plutôt que par la relecture :
`check:architecture`, les tests d’architecture .NET, SonarCloud à zéro issue, les seuils de
couverture, les tests contre une vraie MongoDB. Les procédures répétées (livrer une fonctionnalité,
vérifier un changement, la maintenance) sont des skills de [`.claude/skills/`](.claude/skills/).
Une seule passe agit sans me demander : la maintenance autonome, que je lance à la main, dans les
garde-fous écrits de son skill. Le point [Développement assisté par agents IA](https://www.movie-picker.fr/tech#point-agents) du
dossier technique détaille ce fonctionnement.

## Démarrer

Node 20.19+, 22.13+ ou 24+, pnpm, le SDK .NET 10, et Docker pour la base MongoDB.

```bash
pnpm install
pnpm dev:aspire   # MongoDB, API sur :4000, front sur :5173, tableau de bord sur :15180
```

Un AppHost [Aspire](https://aspire.dev) démarre la base, attend qu’elle réponde, lance l’API puis le
front, et sert un tableau de bord où se lisent les traces, les métriques et les journaux de l’API.
Au premier démarrage, l’API sème comptes et soirées de démonstration : l’application est cliquable
immédiatement, la page de connexion offrant un accès direct au compte de démonstration. La recherche
de films demande `TMDB_READ_ACCESS_TOKEN` (ou `TMDB_API_KEY`) dans un fichier `.env` à la racine,
copié de `.env.example`. Le reste (lancement sans Aspire sur une base de son choix, identifiants de
démonstration, catalogue des scripts, structure du dépôt) est dans [`docs/development.md`](docs/development.md).

## Qualité

En bref : un commit dont la CI n’est pas verte ne peut pas partir en production, et la CI refuse
une couche d’architecture traversée, un avertissement de compilation, une couverture sous son
seuil ou la moindre issue SonarCloud. Le détail, porte par porte :

- **`check:architecture`** refuse un commentaire dans le code, un contrôleur qui touche à la
  base sans passer par un cas d’usage, une écriture dans une soirée que les autres participants
  ne verraient pas passer, une dépendance entre features non déclarée, une valeur littérale dans un CSS module, une
  cible tactile sous 44 px. Chaque règle vit dans un module de `scripts/architecture/`, avec un
  cas qui doit échouer et un qui doit passer.
- **Le compilateur tient les couches** : l’API a un projet par couche, et le domaine n’a aucun
  paquet, l’application ne référence ni ASP.NET Core, ni MongoDB, ni les adaptateurs.
  `LayerDependencyTests` garde le reste : les contrôleurs, le rangement des types, les références.
- **Le build Release refuse tout avertissement** (`-warnaserror`, analyseurs .NET et
  SonarAnalyzer), et `dotnet format` vérifie espaces et style.
- **Les tests d’intégration tournent contre une vraie MongoDB** en replica set, seul chemin qui
  exécute les adaptateurs Mongo et les transactions. Un inventaire compare les index réellement
  créés à la liste attendue.
- **Toute la suite Playwright tourne avec navigateur réel et base réelle ensemble**, Chromium et
  WebKit pour les mises en page iPhone.
- **Les seuils de couverture sont des portes** : front 93 % d’instructions et 94 % de lignes, API
  91 % de lignes, adaptateurs Mongo 94 % de lignes, mesurés séparément.
- **SonarCloud reste à zéro issue et à A partout** sur toute la branche, pas seulement sur le
  nouveau code.
- **Sécurité** : Gitleaks sur l’arbre de travail, `actionlint`, `shellcheck` et `zizmor` sur les
  workflows, audit Trivy des dépendances, CodeQL.
- **Avant de figer une version**, `pnpm run release` rejoue le build Release, les diagnostics que
  SonarCloud importe et `dotnet format` si l’API a changé, `tsc` et ESLint si le front a changé.
- **Stryker.NET** est disponible hors CI pour savoir si les tests d’une zone vérifient quelque
  chose ou se contentent de la parcourir.

## Déploiement

- **Pousser sur `master` ne déploie rien.** `.github/workflows/ci-cd.yml` joue les portes de
  qualité ; `.github/workflows/deploy.yml` met en ligne sur déclenchement, la recette
  `staging.movie-picker.fr` d’abord, puis la production, cible par cible (tout, front, API).
- **La production refuse de partir** si la CI du commit n’est pas verte ou si la recette ne sert
  pas exactement ce commit, et elle redéploie l’image que la recette exécute, sans la reconstruire.
  S’y ajoutent les seuils Lighthouse et le scan Trivy de l’image.
- **L’API n’est jamais promue avant d’être vérifiée** : chaque révision est déployée sans trafic,
  éprouvée sur son URL taguée, et ne reçoit d’utilisateurs qu’une fois ses sondes vertes.
- **Le front est publié comme une version immuable** de Firebase Hosting, en-têtes de sécurité et
  paliers de cache compris, puis mis en service d’un coup ; les versions précédentes restent
  servables pour un retour arrière.
- **Les routes publiques indexables sont prérendues** au build : un moteur d’indexation ou un aperçu
  de lien reçoit le contenu et les métadonnées de la page, pas une coquille vide.
- **Flux continu** : chaque fonctionnalité ou correctif rejoint `master` le jour où il est prêt et
  part en production dans la journée. Sa version se calcule depuis le `CHANGELOG.md` ; le tag et
  la release GitHub ne sont créés qu’une fois la production à jour.
- **Chaque version publiée est vérifiable** : l’image de l’API et chaque fichier du site portent
  une provenance de build et un SBOM CycloneDX signés par GitHub Actions avec Sigstore, joints à
  la release avec la commande qui les vérifie. Le déploiement en production refuse une image dont
  la provenance n’a pas été signée par `deploy.yml` sur `master`, à partir du commit déployé. `scorecard.yml` publie chaque semaine le score
  OpenSSF Scorecard du dépôt, affiché en tête de ce fichier.
- **Workflows annexes** : `backup-mongo.yml` sauvegarde la base chaque jour et restaure l’archive
  pour la vérifier avant de la publier ; `rollback.yml` et `rollback-front.yml` reviennent en
  arrière, API puis front ; `security-scan.yml` tient la veille de vulnérabilités ; `infra.yml`
  planifie et applique l’infrastructure Terraform (`infra/terraform/`) ; `scorecard.yml` publie le
  score OpenSSF Scorecard ; `web-legacy.yml` publie
  l’ancienne adresse du site. « Copilot », visible dans l’onglet Actions, n’a pas de fichier dans
  le dépôt : c’est le workflow que GitHub crée lui-même pour une revue de code Copilot, essayée une
  fois le 2026-08-25.

## Documentation

| Document | Contenu |
| --- | --- |
| [Dossier technique](https://www.movie-picker.fr/tech) | La version longue de tout ce qui précède, publiée dans l’application |
| [`AGENTS.md`](AGENTS.md) | Règles du dépôt pour les agents, et la table de celles de chaque zone ([`.claude/rules/`](.claude/rules/)) |
| [`docs/adr/`](docs/adr/README.md) | Décisions d’architecture : contexte, choix, alternatives écartées, ce que le choix coûte |
| [`docs/development.md`](docs/development.md) | Installation détaillée, seed, scripts, tests, structure |
| [`docs/design-system.md`](docs/design-system.md) | Jetons et composants partagés du front, props, états et garanties d’accessibilité |
| [`CHANGELOG.md`](CHANGELOG.md) | Journal des versions, Keep a Changelog et SemVer |
| [`docs/roadmap.md`](docs/roadmap.md) | Ce qui vient ensuite, le backlog et les idées écartées |
| [`docs/technical-debt.md`](docs/technical-debt.md) | Dette technique, contraintes et impasses connues |
| [`docs/runbook-mongodb-restore.md`](docs/runbook-mongodb-restore.md) | Remettre une sauvegarde MongoDB dans le cluster de production |
| [`docs/runbook-admin.md`](docs/runbook-admin.md) | Nommer un administrateur, entrer dans la console d’administration, vérifier son journal |
| [`archive/`](archive/) | L’ancienne application mobile et les premiers documents, gelés et conservés pour l’historique, hors du périmètre construit et déployé |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Projet personnel : comment signaler un problème ou proposer une idée |
| [`SECURITY.md`](SECURITY.md) | Signaler une faille, par un canal privé |

## Licence

Code publié pour être lu, pas pour être réutilisé : tous droits réservés, voir
[`LICENSE`](LICENSE). C’est un projet personnel : les issues et les retours sont bienvenus, les
contributions de code ne sont pas fusionnées, [`CONTRIBUTING.md`](CONTRIBUTING.md) dit pourquoi et
[`SECURITY.md`](SECURITY.md) comment signaler une faille. Movie Picker utilise l’API de The Movie
Database sans être approuvé ni certifié par TMDB.
