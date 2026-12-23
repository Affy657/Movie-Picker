# Guide de développement

Ce qui ne tient pas dans le [README](../README.md) : préparer son environnement, comprendre les
données de démonstration, connaître les scripts et savoir où se trouvent les choses. Les règles à
respecter en écrivant du code sont dans [`AGENTS.md`](../AGENTS.md).

## Prérequis

- **Node.js** 20.19+, 22.13+ ou 24+, et **pnpm** 10.
- **SDK .NET 10** pour l'API.
- **Docker**, pour la base MongoDB de l'API, les tests d'intégration et la suite e2e, pour la voie
  docker de `verify:local` (Gitleaks, lint des workflows, Terraform, Trivy) et pour lancer
  Terraform, qui n'est pas installé sur le poste (voir [`infra/README.md`](../infra/README.md)).

MongoDB est un prérequis : l'API refuse de démarrer sans `MONGODB_URI`. Docker suffit : `pnpm
dev:aspire` lance la base avec le reste, et la section suivante dit comment en lancer une à part.

Contrôle rapide : `node scripts/check-prereqs.js` et `dotnet --version`.

## Configuration

### La base

**L'API ne tourne que sur MongoDB.** Sans `MONGODB_URI`, elle s'arrête au démarrage avec un message
qui dit comment lancer la base locale. Les adaptateurs en mémoire ne sont plus que des doublures
de tests, dans le projet `MoviePicker.Api.TestSupport`, et l'API ne les enregistre jamais : une
méthode de port ne s'écrit qu'une fois dans le code de production.

Viser une base **dédiée et jetable**, jamais celle de production : le seed de Development et les
tests E2E écrivent dedans. Un garde-fou refuse d'ailleurs de démarrer en Development sur la base
`moviepicker`, et les suites de tests refusent en plus `moviepicker_dev`.

Le plus simple est le conteneur des tests, un MongoDB en replica set (la seule topologie où les
transactions d'`IUnitOfWork` tournent) que `scripts/mongo-replica-set.mjs` démarre avec l'image
épinglée, recrée s'il tourne sur une autre image, puis attend jusqu'à ce qu'il accepte les écritures :

```bash
node scripts/mongo-replica-set.mjs --container movie-picker-mongo-test --port 27018
```

Ce qui donne `MONGODB_URI=mongodb://127.0.0.1:27018/moviepicker_local?directConnection=true`. Le même
conteneur sert à `pnpm run test:api:mongo` et à `pnpm run test:e2e:local`, chacun dans ses propres
bases (`moviepicker_it_*`, `moviepicker_e2e`) : la base locale y survit, mais disparaît avec le
conteneur quand l'image épinglée change. Sur Atlas, un cluster gratuit M0 suffit, la chaîne de
connexion se récupère dans la console.

### La clé TMDB

Compte gratuit sur [themoviedb.org](https://www.themoviedb.org/), puis Réglages puis API. La page
donne deux identifiants, l'API accepte l'un ou l'autre : le **jeton d'accès en lecture** (v4), à
poser dans `TMDB_READ_ACCESS_TOKEN`, est préféré parce qu'il voyage dans un en-tête `Authorization`
et n'apparaît donc jamais dans l'adresse des requêtes sortantes ; la **clé v3**, dans `TMDB_API_KEY`,
reste acceptée et l'API la pose elle-même en `api_key` dans la query string quand aucun jeton n'est
configuré. Sans l'un des deux, la recherche de films et les pages d'exploration restent vides, le
reste de l'application fonctionne.

### La clé DoesTheDogDie

Facultative. Les trigger warnings des fiches films viennent de
[DoesTheDogDie](https://www.doesthedogdie.com/) : compte gratuit, clé sur la page Profil, à poser dans
`DOES_THE_DOG_DIE_API_KEY`. L'offre gratuite est réservée à un usage non commercial et plafonnée à
30 requêtes par minute et 5 000 par mois, d'où un cache d'une semaine par titre côté API. Leurs
conditions imposent la mention « Powered by DoesTheDogDie.com » avec un lien vers le site sur chaque
vue qui montre ces données. Sans clé, aucun trigger warning ne s'affiche ; avec `E2E_STUB_TMDB=1`,
une source factice répond à la place (le titre 999002 a deux avertissements).

### La clé Movie of the Night

Facultative. Les liens directs vers les plateformes de streaming de la fiche d'un film viennent de la
[Streaming Availability API](https://developers.movieofthenight.com/) de Movie of the Night, à poser
dans `MOVIE_OF_THE_NIGHT_API_KEY`. L'offre gratuite donne 1 000 requêtes par mois, puis refuse
jusqu'au mois suivant : l'API garde la réponse un jour par titre, ne demande rien pour un titre que
TMDB ne dit disponible nulle part et s'arrête à 30 appels par jour. Ce plafond est neutralisé en
Development et compté par base : la clé ne vit qu'en production, et un essai local prend une autre
clé, sans quoi il puise sans limite dans le quota mensuel de la production. Sans clé, chaque logo ouvre la page TMDB du film
comme avant ; avec `E2E_STUB_TMDB=1`, une source factice met tous les titres sur Netflix.

### La note Letterboxd

Sans clé ni compte : la note moyenne Letterboxd d'un film se lit sur sa page publique
(`letterboxd.com/tmdb/<id>/` redirige vers `/film/<slug>/`, dont les données structurées portent la
moyenne et le nombre de notes), gardée trois jours par film côté API et plafonnée à 60 lectures par
minute et 600 par jour. Letterboxd n'a pas d'API publique et ses conditions d'utilisation interdisent
la lecture automatisée sans accord, comme pour la synchronisation des listes. Avec
`E2E_STUB_LETTERBOXD=1`, une source factice répond à la place (le film 999001 est noté 3,87). Le
canari hebdomadaire de `security-scan.yml` lit aussi la note d'Inception.

### Le fichier `.env`

Copier `.env.example` en `.env` à la racine et renseigner `MONGODB_URI` et `TMDB_READ_ACCESS_TOKEN`
(ou `TMDB_API_KEY`). Toutes
les autres variables ont un défaut utilisable en local, `.env.example` documente chacune.

Attention au chargement, il a déjà coûté une séance de débogage. L'API ne lit pas un fichier mais
les **fusionne en remontant** depuis le répertoire courant, jusqu'à huit niveaux au-dessus. Pour une
clé donnée, le fichier le plus proche gagne et les parents ne remplissent que ce qui manque. Un
`.env` local ne contenant qu'une seule variable suffit donc à masquer les autres du fichier racine.
Conséquence directe : vider une variable ne la neutralise pas, elle redevient éligible au
remplissage par un parent.

Optionnel : `apps/web/.env` pour pointer le front vers une autre API que `http://localhost:4000`,
via `VITE_API_URL` (voir `apps/web/.env.example`).

En Development, `localhost` et `127.0.0.1` sont autorisés sans configuration CORS. En Production et
dans l'image Docker, l'API exige `ALLOWED_ORIGINS`, les origines du front séparées par des virgules
et sans slash final.

### Lancer tout avec Aspire

```bash
pnpm dev:aspire
```

L'AppHost [Aspire](https://aspire.dev) (`apps/api-dotnet/MoviePicker.AppHost/AppHost.cs`) décrit
l'environnement local : MongoDB en replica set dans Docker, l'API en Debug sur
`http://localhost:4000` une fois la base prête, puis `pnpm install --frozen-lockfile` et le front sur
`http://localhost:5173` une fois `/health/ready` au vert. Aucun `MONGODB_URI` à poser : l'AppHost
fournit le sien à l'API, qui passe devant celui du `.env` ; les autres variables du `.env` (TMDB,
OAuth) restent lues. Ctrl+C arrête l'ensemble.

- **Le premier lancement télécharge la CLI Aspire** (180 Mo, par `dnx`, à la version des paquets de
  l'AppHost) : elle porte l'orchestrateur et le tableau de bord. Un poste qui a déjà la commande
  `aspire` s'en sert. Elle envoie des statistiques d'usage à Microsoft, que coupe la variable
  d'environnement `ASPIRE_CLI_TELEMETRY_OPTOUT=true` ; le tableau de bord n'en envoie pas, le profil
  de lancement le règle.
- **Le tableau de bord** est sur `http://localhost:15180`, le lien affiché au lancement porte son
  jeton de connexion. L'API y envoie ses traces (toutes, sans échantillonnage), ses métriques et ses
  journaux, chaque journal relié à sa trace. La page des traces montre aussi les lectures de fond de
  MongoDB (change stream, passes de rappel) : le filtre « Type » sur HTTP ne garde que les requêtes.
- **Les données** vivent dans un volume Docker propre à chaque copie du dépôt et survivent à l'arrêt.
  Pour repartir de zéro, arrêter l'environnement puis supprimer le volume
  `moviepicker.apphost-…-mongodb-data` (`docker volume ls`). Le mot de passe de la base est tiré au
  premier lancement et rangé dans `~/.aspire/secrets/` : si ce dossier disparaît, supprimer aussi le
  volume.
- **Deux worktrees à la fois** : `dnx aspire.cli run --isolated` dans le second prend des ports libres
  et sa propre base. La connexion Google ou GitHub demande les ports habituels.
- **En ligne de commande**, avec la CLI installée (`dotnet tool install --global Aspire.Cli`),
  `aspire start` et `aspire stop` lancent et arrêtent en arrière-plan, `aspire logs api` lit les
  journaux et `aspire otel traces api --has-error` les traces en erreur.

L'export suit la variable standard `OTEL_EXPORTER_OTLP_ENDPOINT`, que pose Aspire
(`OpenTelemetrySetup`) : n'importe quel collecteur OTLP la reçoit de la même façon. En production et
en recette, cette variable est absente et l'API envoie à Google Cloud.

Pourquoi Aspire s'arrête au poste : [`docs/adr/0014-environnement-local-aspire.md`](adr/0014-environnement-local-aspire.md).

### Lancer sans Aspire

Sur la base de `MONGODB_URI`, celle du conteneur de test ou un cluster Atlas de développement :

```bash
pnpm dev:full          # les deux ensemble
pnpm dev:api-dotnet    # API seule, http://localhost:4000, /health et /swagger
pnpm dev:web           # front seul, http://localhost:5173
```

Les variantes `dev:web:log` et `dev:api-dotnet:log` écrivent dans `logs/` au lieu du terminal.

Les variantes `dev:full:b`, `dev:web:b` et `dev:api-dotnet:b` lancent une seconde paire sur
`http://localhost:5273` et `http://localhost:4100`, pour faire tourner deux agents ou deux worktrees
côte à côte sans se marcher sur les ports. Elles partagent la même base `moviepicker_dev` que la
première paire ; les configurations `full-b`, `web-b` et `api-b` de `.claude/launch.json` les reprennent.

En Development, la page de connexion affiche un bouton qui ouvre directement la session du compte
de démonstration, sans saisir d'identifiants.

## Comptes de démonstration

En Development, l'API crée des comptes et des données de démonstration au démarrage. La
configuration est dans `apps/api-dotnet/MoviePicker.Api/appsettings.Development.json`, section
`DevelopmentSeed`, surchargeable par variables `DevelopmentSeed__*`.

Le seed vit dans `apps/api-dotnet/MoviePicker.Api.DevelopmentSeed/` et n'entre dans
`MoviePicker.Api.dll` qu'en **build Debug** : le fichier `MoviePicker.Api.DevelopmentSeed.projitems`
n'est importé par l'API qu'en Debug, et son enregistrement (`AddDevelopmentSeed`) est derrière
`#if DEBUG`. L'assembly publiée (`dotnet publish -c Release`, l'image Docker) n'en contient rien.
`pnpm dev:api-dotnet`, `pnpm dev:full` et les configurations de `.claude/launch.json` passent par
`dotnet run` sans `-c`, donc en Debug, seed compris ; une API lancée en `-c Release` (celle de
`pnpm run test:e2e:local`, l'instance isolée du skill `/verify`) démarre sans seed, sur les comptes
que la base contient déjà. Ce n'est pas un projet `.csproj` que l'API référencerait : le seed
appelle les cas d'usage de l'API, une référence dans l'autre sens ferait un cycle. Le projet de
tests unitaires importe les mêmes sources en Release, pour que leurs tests tournent dans les deux
configurations ; en Debug, il les lit dans l'API.

| Compte | E-mail | Mot de passe | Particularité |
| --- | --- | --- | --- |
| Principal | `dev@test.local` | `DevTest123!` | Hôte de plusieurs soirées |
| Alice | `alice@test.local` | `AliceTest123!` | Profil public |
| Bob | `bob@test.local` | `BobTest12345!` | Profil public |
| Carla | `carla@test.local` | `CarlaTest123!` | Profil privé, sert à vérifier le 404 |
| David | `david@test.local` | `DavidTest123!` | Profil public |
| Zoé | `zoe@test.local` | `ZoeTest1234!` | Profil public que personne ne suit, sert à la recherche de comptes sans accent (`zoe`, `lefevre`) |

Chaque compte n'est créé que si son adresse est absente de la base.

- `SeedSampleEvents` ajoute quelques soirées au compte principal.
- `SeedScenarioDemos` ajoute un jeu de soirées couvrant les états intéressants : multi-participants,
  roue tirée puis clôturée, capacité atteinte, retrait d'un participant, tirage gelé, soirée passée,
  soirée à échéance, soirée vide, soirée annulée. Côté V1.6 : une limite d'un vote par participant
  avec le compte principal à quota, un marathon à trois gagnants dont deux déjà tirés et annoncés,
  une trilogie terminée à trois gagnants (deux à la roue, un désigné) et une série hebdomadaire dont
  l'occurrence précédente est close et la suivante créée par la vraie passe de récurrence. Plus
  quatre modèles de soirée (trois sur le compte principal, un chez Alice), des watchlists (Alice
  publique, Bob masquée, Zoé publique, trois films sur le compte principal), un graphe de suivi
  entre comptes et des notifications. `DevelopmentScenarioSeedTests` rejoue toute la seed sur les
  doublures en mémoire et refuse une étape qui journalise un avertissement.

Pour couper : `DevelopmentSeed__Enabled=false`, ou finement `DevelopmentSeed__SeedSampleEvents=false`
et `DevelopmentSeed__SeedScenarioDemos=false`.

## Scripts

Tous se lancent à la racine du dépôt.

| Script | Rôle |
| --- | --- |
| `pnpm dev:aspire` | Démarrage local complet par Aspire : MongoDB, API, front et tableau de bord des traces |
| `pnpm dev:full`, `pnpm dev:web`, `pnpm dev:api-dotnet` | Démarrage local sans Aspire, sur la base de `MONGODB_URI` |
| `pnpm build` | Build du front par Turbo |
| `pnpm lint`, `pnpm run lint:eslint` | Types puis règles ESLint côté front ; la seconde forme ne joue que les règles |
| `pnpm run check:static` | Toutes les portes statiques : architecture, tests des scripts, accord des secrets montés, compatibilité du contrat avec la version publiée, `pnpm lint`, Prettier, knip ; c'est le hook pre-push, le job `lint-web` et la voie node de `verify:local` |
| `pnpm run check:architecture` | Règles d'architecture |
| `pnpm run check:secret-mounts` | Compare, pour la production et la recette, les secrets que `deploy.yml` monte aux listes de `infra/terraform` ; échoue sur tout écart absent de `ALLOWED_GAPS`, et sur un écart autorisé qui n'existe plus |
| `pnpm run check:unused` | Fichiers, exports et dépendances inutilisés (knip) |
| `pnpm run check:workflows` | actionlint (+ shellcheck) et zizmor sur `.github/`, par Docker, joué tel quel par le job `lint-workflows` |
| `pnpm run check:terraform` | `terraform fmt -check` puis `validate` sur chaque module racine de `infra/terraform/`, par Docker, joué tel quel par le job `lint-terraform` |
| `pnpm run check:secrets` | Gitleaks sur l'arbre de travail, par Docker, joué tel quel par le job `gitleaks` |
| `pnpm run check:audit` | Trivy sur `pnpm-lock.yaml` (HIGH avec correctif, puis tout CRITICAL), par Docker, joué tel quel par le job `audit` |
| `pnpm run terraform -- <commande>` | Terraform depuis son image épinglée, bucket d'état et jeton GCP fournis par l'enveloppe, voir `infra/README.md` |
| `pnpm format`, `pnpm format:check` | Prettier |
| `pnpm run format:dotnet`, `pnpm run format:dotnet:check` | Style C#, après `dotnet restore` ; la vérification joue les passes `whitespace` et `style`, les analyseurs étant ceux du build |
| `pnpm test`, `pnpm run test:coverage` | Tests front, Vitest |
| `pnpm run test:changed` | Tests front touchés par le diff depuis `origin/master`, la boucle d'avant push |
| `pnpm run test:api:mongo` | Tests d'intégration API contre une vraie MongoDB, avec la porte de couverture des adaptateurs Mongo, puis les tests des scripts qui interrogent MongoDB (`scripts/mongo-tests/`, la requête de `pnpm run usage` et le retrait de `pnpm run photo:remove` sur des documents semés) ; joué tel quel par le job `test-api` |
| `pnpm run test:api:mutation` | Passe Stryker.NET sur `Domain/`, rapport dans `artifacts/stryker`, puis porte du score contre `thresholds.break` de `stryker-config.json` ; jouée chaque lundi par `mutation.yml` |
| `pnpm run test:e2e`, `pnpm run test:e2e:ci` | Playwright, la seconde forme construisant le front avec un stub TMDB ; l'API tourne sur la base de `E2E_MONGODB_URI`, que le job `e2e` pose et sans laquelle elle refuse de démarrer |
| `pnpm run test:e2e:local` | La suite Playwright depuis le poste, serveurs de dev allumés : API de test en Release sur 5010, sur MongoDB (le conteneur de test sur 27018, base `moviepicker_e2e` vidée à chaque run, ou `E2E_MONGODB_URI`), front construit contre elle |
| `pnpm run openapi:sync` | Régénère le contrat OpenAPI (`openapi:export`), les types du front (`openapi:types`) puis la copie publiée (`openapi:publish`), à committer avec le changement d'API qui les a fait bouger |
| `pnpm run openapi:publish` | Écrit la copie compacte du contrat que sert la documentation `/tech/api` (`apps/web/public/openapi-v1.json`) |
| `node scripts/api-changelog.mjs [version]` | Réécrit l'historique des changements de l'API que montre `/tech/api` (routes et champs ajoutés ou retirés à chaque tag `v*`, plus l'arbre courant sous `version` si elle est donnée) ; `pnpm run release` le lance |
| `pnpm run openapi:types:check` | Dérive des types générés et de la copie publiée par rapport au contrat exporté |
| `pnpm run check:contract-compat [<ref>]` | Compare le contrat de la dernière version publiée (dernier tag `v*` d'`origin`, ou `<ref>`) à l'arbre courant : échoue si une route, une méthode ou une propriété de réponse lue par le front N-1 a disparu ou est devenue optionnelle, sauf retrait daté de `ALLOWED_REMOVALS` |
| `pnpm run check:removal-schedule` | Échéancier des retraits datés (`scripts/removal-schedule.json` et migrations de données) : échoue quand une date est passée et que la chose existe encore, ou quand une ligne ne prouve plus rien ; règles dans `.claude/rules/data-migrations.md` |
| `pnpm --filter web prerender` | Prérendu des routes publiques indexables, à lancer après un build |
| `pnpm run lighthouse` | Lighthouse sur le build, demande Node 22+ et Chrome |
| `pnpm run capture:screenshots` | Captures du README, sur l'application lancée en local |
| `pnpm run record:demo`, `pnpm run edit:demo` | Vidéo du README : tournage des plans, puis montage en MP4 (section « Vidéo du README ») |
| `pnpm run usage [-- --days 30 \| --since AAAA-MM-JJ] [--db <base>] [--json]` | Ce qui sert sur une période de jours de Paris : l'entonnoir du lien d'une soirée, lu dans les totaux anonymes que l'API tient par jour (`usage_counts`), et l'usage des fonctionnalités, lu dans la base (notes, recaps, pioches, « À voir », Letterboxd). Lecture seule, par l'image MongoDB épinglée dans Docker ; l'URI vient de `MONGODB_URI` ou du secret du même nom par gcloud. La requête est testée par `scripts/mongo-tests/usage.test.mjs`, que joue `pnpm run test:api:mongo`, et ce test refuse un champ semé que les documents de l'API ne déclarent plus. Le tableau de bord PostHog « Ce qui sert » montre le détail des visiteurs qui acceptent la mesure |
| `pnpm run photo:remove -- --handle <handle> --photo avatar\|banner [--db <base>]` | Retire une photo de profil ou une bannière signalée : efface le pointeur du compte et les images stockées, en une transaction, **en production** sans `--db`. Même accès que `pnpm run usage` (Docker, `MONGODB_URI` ou le secret par gcloud). Procédure complète dans [`runbook-photo-moderation.md`](runbook-photo-moderation.md) |
| `pnpm run verify:local` | La chaîne complète, quatorze étapes en trois voies concurrentes puis la suite front seule, durées affichées en fin de run ; chaque porte qu'elle partage avec la CI y passe par le même `pnpm run` |

## Captures du README

`pnpm run capture:screenshots` refait les quatre images de `docs/screenshots/` sur l'application
lancée en local. Le script se connecte au compte de démonstration, renomme le profil, crée une
soirée propre (six films, quatre participants, des votes, roue selon les votes), retire de la liste les films sans
affiche, puis photographie la soirée, la roue qui tourne, le tirage et l'accueil en
1280 x 800, thème sombre. La soirée tombe le vendredi suivant, comme le dit son titre. Les films sont proposés par les quatre participants à tour de rôle.

L'API doit tourner **sur une base jetable**, puisque le script y écrit sa soirée de démonstration,
et **avec une clé TMDB**, sinon les affiches manquent. Le conteneur de test s'y prête, avec une
base à part que le seed de Development remplit au démarrage des comptes dont le script se sert.
`MOVIEPICKER_TEST_CONTEXT` empêche l'API de remonter les dossiers parents jusqu'au `.env` du dépôt
principal, ce qui compte depuis un worktree. Avant les captures, une commande retire les soirées
du seed, sinon l'accueil met en avant l'une d'elles au lieu de la soirée de démonstration. La
dernière commande vide la base une fois les captures faites.

```bash
node scripts/mongo-replica-set.mjs --container movie-picker-mongo-test --port 27018
MOVIEPICKER_TEST_CONTEXT=1 MONGODB_URI="mongodb://127.0.0.1:27018/moviepicker_captures?directConnection=true" TMDB_API_KEY=<clé> pnpm run dev:api-dotnet
pnpm run dev:web
docker exec -e HOME=/tmp movie-picker-mongo-test mongosh --quiet --eval 'db.getSiblingDB("moviepicker_captures").events.deleteMany({})'
pnpm run capture:screenshots
docker exec -e HOME=/tmp movie-picker-mongo-test mongosh --quiet --eval 'db.getSiblingDB("moviepicker_captures").dropDatabase()'
```

Les états qui gâchent une capture sont déjà traités : bandeau de consentement et fenêtre « Quoi de
neuf » fermés, carte « Finir mon profil » masquée, images paresseuses chargées par un défilement complet, animations coupées.

`apps/web/src/app/pages/tech/soiree-1280.webp` et `soiree-640.webp`, la capture du dossier
technique, viennent de `02-soiree.png` :

```bash
ffmpeg -i docs/screenshots/02-soiree.png -c:v libwebp -quality 80 apps/web/src/app/pages/tech/soiree-1280.webp
ffmpeg -i docs/screenshots/02-soiree.png -vf scale=640:-1:flags=lanczos -c:v libwebp -quality 80 apps/web/src/app/pages/tech/soiree-640.webp
```

## Vidéo du README

La vidéo de présentation se fait en deux temps, sur la même installation que les captures (base
jetable, clé TMDB, seed de Development).

`pnpm run record:demo` tourne les plans dans Chromium et les range dans `artifacts/demo/takes/`,
un dossier par plan (images JPEG de la capture d'écran continue de Chromium et `take.json`, qui
horodate chaque image et relève l'instant de chaque clic et la position des éléments montrés, que
le montage reprend pour couper et cadrer) : une soirée créée depuis l'accueil, le lien copié dans
la fenêtre « Soirée créée », la pioche filtrée lancée depuis cette fenêtre (la soirée n'apparaît
jamais vide), les amis qui arrivent un à un dans la liste des participants, une invitée sans
compte sur iPhone, les propositions des amis, les votes et les réactions, la roue, le logo d'une
plateforme sur le film choisi, la note du film, puis un tour des features (Découvrir, fiche d'un
film, listes, sondage de dates et page d'un groupe, réglages d'une soirée, notifications, profil,
apparence, mini-jeu Pop-corn, dossier technique) et trois écrans de téléphone. La soirée commence
sept minutes après sa création, le temps que la note s'ouvre : le plan de la note attend ce début.
Le compte de démonstration devient Adrien, huit amis le rejoignent (Alice, Bob et Carla du seed,
Hugo, Inès, Malik, Sarah et Tom créés au premier tournage), l'invitée s'appelle Léa ; les soirées du
seed créées par le compte de démonstration sont supprimées, pour que l'accueil montre la soirée
tournée. Le groupe reçoit six soirées passées, avec gagnant et notes, que `history.mjs` crée par
l'API puis antidate dans la base par `mongosh` (conteneur `mp-mongo` et base `moviepicker_dev` par
défaut, `DEMO_MONGO_CONTAINER` et `DEMO_MONGO_DATABASE` sinon) ; `showcase.mjs` pose les favoris, la
bannière, un sondage de dates et des notifications d'arrivée en streaming. La capture se fait à
1,5 fois la taille de la page (`DEMO_SCALE`), et le flou derrière les fenêtres est remplacé par un
voile plus sombre pendant le tournage, sans quoi Chromium ne suit plus. Les téléphones sont des
iPhone 17 Pro en plein écran, comme l'application installée (marges de sécurité posées par CDP). Un
curseur dessiné dans la page montre chaque clic, un rond chaque toucher sur téléphone. Des noms de
plans en argument n'en rejouent qu'une partie (`night`, `phone` et les plans du tour, liste dans le
skill), et `phone` reprend la soirée du dernier `night`. `DEMO_TAKES` range les plans dans un
autre dossier.

Pour que l'adresse affichée dans l'application soit `www.movie-picker.fr`, Chromium résout
`www.movie-picker.fr` et `api.movie-picker.fr` vers les serveurs locaux : le front se lance avec
l'API sous ce nom et l'accepte comme hôte, l'API accepte cette origine.

```bash
ALLOWED_ORIGINS=http://www.movie-picker.fr MOVIEPICKER_TEST_CONTEXT=1 MONGODB_URI="mongodb://127.0.0.1:27018/moviepicker_captures?directConnection=true" TMDB_API_KEY=<clé> pnpm run dev:api-dotnet
VITE_API_URL=http://api.movie-picker.fr __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=www.movie-picker.fr pnpm run dev:web
pnpm run record:demo
pnpm run edit:demo
```

`DEMO_WEB_PORT` et `DEMO_API_PORT` (5173 et 4000 par défaut) disent où tournent les deux serveurs.

`pnpm run edit:demo` monte les plans dans `scripts/demo-video/stage.html` (titres animés, fenêtre
de navigateur, zooms centrés sur les éléments relevés au tournage, accélérations des temps morts,
téléphones) et encode
`artifacts/demo/movie-picker.mp4`, en 1920 x 1080 à 30 images par seconde. Le découpage, les
textes et les mouvements de caméra sont dans `scripts/demo-video/edit.mjs`. Des secondes en
argument ne rendent que ces images, dans `/tmp/stills/`, pour vérifier un changement sans tout
encoder, et `--plan` liste les scènes avec leur début et leur durée. Le skill `/demo-video`
(`.claude/skills/demo-video/SKILL.md`) dit comment faire évoluer la vidéo : ce qu'elle doit montrer,
comment ajouter un plan et une scène, comment relire le montage. Le README affiche `docs/screenshots/demo.webp`, la conversion en WebP animé à 880 px et
12 images par seconde (GitHub ne lit pas une vidéo rangée dans le dépôt). L'encodeur
`libwebp_anim` ne réécrit que ce qui change d'une image à l'autre : le fichier tient sous 10 Mo,
au-delà desquels GitHub peut ne plus afficher une image du README, quand `libwebp` dépasse 17 Mo
pour la même vidéo. À 2 min 09, la qualité 42 donne 9,6 Mo ; baisser `-quality` si le montage
s'allonge :

```bash
ffmpeg -i artifacts/demo/movie-picker.mp4 -vf "fps=12,scale=880:-1:flags=lanczos" -c:v libwebp_anim -quality 42 -compression_level 5 -loop 0 -an docs/screenshots/demo.webp
```

Le MP4 1080p du montage et une version 720p (`-vf scale=1280:-2:flags=lanczos -crf 20`) se
livrent à part, pour la page d'accueil ou un partage : l'image animée du README reste petite.

## Tests

```bash
dotnet test apps/api-dotnet/MoviePicker.Api.Tests/MoviePicker.Api.Tests.csproj
pnpm run test:api:mongo

pnpm exec playwright install chromium   # une seule fois
pnpm run test:e2e:local
```

Les tests unitaires tournent sans base, sur les doublures en mémoire de
`MoviePicker.Api.TestSupport`. **La suite d'intégration exige MongoDB** : sans `MONGODB_TEST_URI`,
chaque test qui démarre l'application échoue sur un message qui renvoie à `pnpm run test:api:mongo`.
C'est un choix : la CI ne la jouait déjà plus que sur MongoDB (job `test-api`), et la garder aussi
sur les doublures aurait demandé à la fabrique de tests de remplacer tout l'enregistrement Mongo
de l'API (dépôts, sessions, clés de chiffrement, index, migrations) pour une exécution que rien ne
vérifie. Les tests d'intégration ne prennent dans `MoviePicker.Api.TestSupport` que de quoi
remplacer un service précis (le cache partagé, le magasin de sessions). Pour en lancer une seule
classe, démarrer le conteneur comme plus haut, puis
`MONGODB_TEST_URI=mongodb://127.0.0.1:27018/?directConnection=true dotnet test
apps/api-dotnet/MoviePicker.Api.IntegrationTests/MoviePicker.Api.IntegrationTests.csproj --filter
<Classe>` : chaque classe y prend sa base jetable. De même, l'API des e2e refuse de démarrer sans
`E2E_MONGODB_URI`, que `pnpm run test:e2e:local` fournit et que le job `e2e` pose.

`pnpm run test:api:mongo` et `pnpm run test:e2e:local` partagent le conteneur
`movie-picker-mongo-test` (port 27018, `MONGO_TEST_PORT` pour un autre) : `scripts/mongo-replica-set.mjs`
le démarre au besoin avec l'image épinglée, le recrée s'il est arrêté ou tourne sur une autre image,
initialise le replica set s'il ne l'est pas et attend qu'il accepte les écritures. Chaque classe de
test d'intégration y prend une base jetable.

## Structure du dépôt

```
movie-picker/
├─ .github/           Workflows (CI, déploiement, retours arrière, infrastructure, sauvegarde,
│                     analyse de sécurité) et actions/, les actions composites qu'ils partagent
├─ apps/
│  ├─ web/            Front React, Vite, TypeScript, PWA
│  └─ api-dotnet/     API ASP.NET Core, solution MoviePicker.slnx : MoviePicker.Api et ses trois
│                     couches (MoviePicker.Api.Infrastructure, .Application, .Domain), ses tests
│                     unitaires (MoviePicker.Api.Tests) et d'intégration (MoviePicker.Api.IntegrationTests),
│                     les doublures en mémoire qu'ils partagent (MoviePicker.Api.TestSupport),
│                     l'AppHost Aspire de l'environnement local (MoviePicker.AppHost) et le seed
│                     de démonstration, compilé dans l'API en Debug seulement
│                     (MoviePicker.Api.DevelopmentSeed)
├─ archive/           Application Expo du cursus et documents gelés, plus construits
├─ artifacts/         Contrat OpenAPI, rapports Lighthouse et Stryker, généré et ignoré par git
├─ configs/           tsconfig et Prettier partagés, budgets Lighthouse, exclusions Sonar
├─ design/            Maquettes de l'application (design/mockups/), publiées dans un canvas Design
├─ docs/              Roadmap, dette technique, design system, runbook de restauration, ce guide,
│                     captures du README
├─ e2e/               Parcours Playwright
├─ infra/             Terraform (infra/terraform/), configuration du site Firebase Hosting et
│                     ancienne adresse du site (infra/web-legacy/)
└─ scripts/           Portes de qualité (check-*.mjs, règles d'architecture dans architecture/),
                      verify:local, MongoDB de test, contrat OpenAPI, Terraform, publication et
                      retour arrière du front, release, Lighthouse, prérequis, captures
```

Le front est découpé par usage, pas par type de fichier. `apps/web/src/features/` porte sept
domaines : `auth` (session, connexion, comptes), `movies` (catalogue, recherche, vitrines, liste « À
voir »), `events` (les soirées, et les films qui y sont proposés), `letterboxd` (import),
`library` (Mes listes, films vus, listes enregistrées et publiques), `profile` (profils publics,
suivis) et `notifications` (boîte de réception, push), chacun avec ses `api/`, `components/`,
`hooks/` et `pages/`. `shared/` est le socle qui n'en connaît aucun : primitives du design system,
client HTTP et contrat généré, i18n, hooks transverses. `app/` est la composition au-dessus des
deux : table des routes, coquille, pages qui assemblent plusieurs domaines (`app/pages/`). Qui peut
importer qui se lit dans `FEATURE_EDGES` (`scripts/architecture/featureEdges.mjs`), seule
description du graphe des features.

L'API suit un découpage hexagonal, un projet par couche ([ADR 0016](adr/0016-un-projet-par-couche.md)),
et une dépendance interdite ne compile pas : `Domain` porte les entités et les règles sans dépendance au
framework, `Application` les cas d'usage (`UseCases/`, un dossier par cas, `UseCases/Shared/` pour
ce que plusieurs partagent), les ports et les DTOs, `Infrastructure` les implémentations concrètes
(MongoDB, TMDB, Letterboxd, push, e-mail), et `MoviePicker.Api` la traduction HTTP (`Controllers`,
`Infrastructure/Web`) et le démarrage.

`check:architecture` fait respecter le découpage du front et ce que le compilateur ne voit pas côté
API. `scripts/check-architecture.mjs` n'en est que le point d'entrée : les règles vivent dans `scripts/architecture/`, un module par famille
(contrôleurs de l'API, `writeSeq`, imports du front, valeurs CSS, primitives, CSS mort), chacun avec
son `*.test.mjs` joué par `pnpm run test:scripts`. Les règles sont expliquées dans `AGENTS.md` et `.claude/rules/`.

## Deux pièges de build

Le paquet `web` enchaîne la génération des chiffres du dossier technique, `tsc`, `vite build`, un
contrôle qui interdit d'embarquer les identifiants de démonstration dans `dist/assets/*.js`, puis
le prérendu des routes publiques indexables dans `dist/prerendered/`. Un `vite build` lancé à la
main dans `apps/web` saute ce contrôle. La première étape réécrit
`apps/web/src/app/pages/tech/generated/techMetrics.ts`, un fichier suivi par git : ne le committer
qu'avec une mise à jour du dossier technique.

La racine force par override une version corrigée de plusieurs dépendances transitives, dont
`basic-ftp` tirée par Lighthouse, pour garder l'audit vert. À réévaluer à chaque montée majeure de
ces outils.
