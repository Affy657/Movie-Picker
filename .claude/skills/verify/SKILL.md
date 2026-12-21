---
name: verify
description: Lancer et piloter Movie Picker (web + api-dotnet) pour vérifier un changement à l'exécution, dans le Browser pane ou par l'API directement. Déclenché avec « /verify ».
---

# Vérifier un changement à l'exécution

Monorepo : `apps/web` (Vite, React, TypeScript) et `apps/api-dotnet` (.NET). `verify:local` joue les tests et le typage ; pour voir un changement fonctionner, il faut lancer la vraie application.

## Lancer

Les configurations de [.claude/launch.json](../../launch.json) se démarrent par `preview_start` :

| Nom | Commande | Port |
|---|---|---|
| `web` | `pnpm --filter web dev` | 5173 (`autoPort`) |
| `api` | `dotnet run --project apps/api-dotnet/MoviePicker.Api` | 4000 |
| `full` | `pnpm run dev:full`, les deux ensemble | 5173 et 4000 |
| `web-b`, `api-b`, `full-b` | seconde paire pour un second agent ou worktree, même base `moviepicker_dev` | 5273 et 4100 |

Si 4000 ou 5173 est déjà pris par le serveur d'une autre session, **ne pas le tuer** : démarrer une instance isolée (voir plus bas) ou la paire `-b`.

## Se connecter en développement

`POST /api/v1/auth/login` avec le compte de démonstration : `{"email":"dev@test.local","password":"DevTest123!"}` (source : `apps/web/src/features/auth/devQuickLoginCredentials.ts`). La réponse pose un cookie de session. La page de connexion a aussi un bouton « Connexion rapide compte développeur » qui fait la même chose côté client.

## Piège : le Browser pane bloque les `fetch` authentifiés entre origines

Si l'API tourne sur un autre port que celui de `VITE_API_URL` (pour ne pas heurter le serveur d'une autre session), les appels `fetch(..., { credentials: 'include' })` du front **échouent en silence dans le Browser pane** (« Failed to fetch »), même quand les en-têtes CORS du serveur sont corrects, ce qu'un `curl -i -H "Origin: ..."` confirme indépendamment (`Access-Control-Allow-Origin` et `Allow-Credentials` présents). Un `fetch` sans identifiants vers la même origine passe : seul le cas authentifié entre origines est bloqué. Reproduit à l'identique que l'API soit un processus de fond brut ou enregistrée par `preview_start` avec une configuration `url` seule. La cause ressemble à une restriction volontaire du bac à sable du Browser pane (empêcher une page pilotée par l'agent d'envoyer des cookies vers un hôte arbitraire), pas à un bug de l'application.

`apps/web/src/shared/api/client.ts` porte aussi `ensureApiIsNotFrontOrigin`, qui lève si l'origine de `VITE_API_URL` est celle de la page : pointer le front sur lui-même avec un proxy de dev pour contourner le blocage demanderait de toucher ce garde-fou, ce qui n'est pas une option.

**Conséquence** : un parcours authentifié dans l'interface ne se vérifie dans le Browser pane que si l'API répond à l'adresse que le front attend déjà (`VITE_API_URL`, normalement l'API de dev sur `:4000`). Si ce port est occupé par une autre session, la vérification graphique d'un parcours authentifié est bloquée : passer par l'API directement.

## Piloter l'API directement (curl)

Fiable, et ça exerce le vrai code qui tourne :

```bash
cookiejar=$(mktemp)
curl -s -c "$cookiejar" -X POST http://localhost:<port>/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"dev@test.local","password":"DevTest123!"}'
curl -s -b "$cookiejar" -X POST http://localhost:<port>/api/v1/<endpoint> \
  -H "Content-Type: application/json" --data-binary @payload.json -w "\n%{http_code}\n"
```

Construire en `-c Release` pour éviter le verrou de fichier d'un build Debug tenu par une autre session (`bin/Debug/**` ouvert). Le seed de démonstration n'existe qu'en Debug : cette instance ne crée aucun compte et se connecte sur ceux que la base contient déjà, ce qui est le cas de `moviepicker_dev`, pas d'une base neuve du conteneur de test :

```bash
cd apps/api-dotnet && dotnet build MoviePicker.Api/MoviePicker.Api.csproj -c Release
ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS=http://localhost:<port> \
  dotnet run --project MoviePicker.Api -c Release --no-launch-profile
```

Le `.env` de la racine est lu par `EnvLoader`, qui ne remplit que les variables **absentes** de l'environnement du processus : passer `GITHUB_TOKEN=...`, `GITHUB_REPO_OWNER=...` et `GITHUB_REPO_NAME=...` en ligne sur la commande de lancement remplace donc les vrais secrets pour une répétition à blanc d'une fonctionnalité qui appelle l'API GitHub (la création de ticket depuis « Proposer une idée », par exemple). Un jeton visiblement invalide et un dépôt inexistant font échouer tout appel réel à `api.github.com` en 401 ou 404, donc rien ne peut être écrit, tout en exerçant la forme de l'appel HTTP, ses URL et sa journalisation.

## Conteneur cloud (fil de projet)

L'environnement cloud « Movie Picker complet » prépare le conteneur avant la session : son script de démarrage installe .NET 10 (`apt-get install dotnet-sdk-10.0`, le proxy bloque `dotnet-install`), fait `pnpm install --frozen-lockfile`, `dotnet restore` et `dotnet tool restore`, installe Chromium et WebKit à la version de Playwright épinglée (`playwright install --with-deps chromium webkit`) et tire l'image MongoDB de `scripts/mongo-replica-set.mjs`. Il ouvre aussi la prod, la recette et leurs API, `sonarcloud.io`, `letterboxd.com`, `api.themoviedb.org` et `image.tmdb.org`. `dotnet --version` absent veut dire que le fil tourne sur un autre environnement : refaire ces étapes à la main, et sans WebKit l'iPhone ne se vérifie que par la CI (`e2e/iphone-layout.spec.ts`).

- Tout d'un coup : `pnpm dev:aspire` démarre MongoDB, l'API et le front (5173 et 4000, seed compris) une fois `dockerd` lancé, et donne les traces : `dnx aspire.cli otel traces api --format Json`, `dnx aspire.cli logs api`. Les points Mongo, API et Front lancent les mêmes pièces à la main.
- Mongo en replica set (sinon toute création de soirée renvoie 500 « Standalone servers do not support transactions ») : le démon Docker ne tourne pas au démarrage, `nohup dockerd > /tmp/dockerd.log 2>&1 &`, puis `node scripts/mongo-replica-set.mjs --container mp-mongo --port 27017`. Tests d'intégration avec `MONGODB_TEST_URI='mongodb://127.0.0.1:27017/?directConnection=true'`.
- API : variables de `e2e/apiServer.ts`, `MONGODB_URI='mongodb://127.0.0.1:27017/moviepicker_dev?directConnection=true'`, `ASPNETCORE_ENVIRONMENT=Development` (le seed Debug crée `dev@test.local`), `dotnet run --project apps/api-dotnet/MoviePicker.Api --no-launch-profile`. Pour de vrais résultats TMDB au lieu du faux (`E2E_STUB_TMDB`), `TMDB_READ_ACCESS_TOKEN` se pose dans les variables de l'environnement.
- Front : `VITE_API_URL=<URL de l'API> pnpm --filter web exec vite --host localhost --port 5173`. Un seul serveur Vite à la fois (verrou `vite:command-lock`).
- Navigateur : Chromium et WebKit de Playwright, contexte `devices['iPhone 13']` pour l'iPhone (section « Compatibilité iPhone et iPad » d'`AGENTS.md`). Sans le script de démarrage, la version épinglée n'a pas son navigateur : une config locale non versionnée avec `launchOptions.executablePath: '/opt/pw-browsers/chromium'` et le seul projet chromium.
- Passkeys : authentificateur virtuel CDP (`WebAuthn.addVirtualAuthenticator`), seulement sur `http://localhost:5173`.
- L'utilisateur ne voit pas ce conteneur : ce qu'il doit regarder part en captures ou en vidéo dans le dossier partagé du projet.

## Nettoyer après une vérification isolée

- Arrêter le processus dotnet supplémentaire : `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort <port> -State Listen | Select-Object -ExpandProperty OwningProcess"` puis `Stop-Process -Id <pid> -Force`.
- Supprimer un `apps/web/.env.local` temporaire.
- Retirer les entrées temporaires ajoutées à `.claude/launch.json` pour enregistrer un port auprès de `preview_start`.
- Laisser tourner les serveurs de dev que l'utilisateur va utiliser pour tester lui-même : ne pas `preview_stop` après sa propre vérification.
