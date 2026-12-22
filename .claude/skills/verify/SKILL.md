---
name: verify
description: Lancer Movie Picker (web et API) et constater un changement à l'exécution, dans un navigateur, dans WebKit pour l'iPhone, ou par l'API. Déclenché avec « /verify », ou avant de rendre un changement visible.
---

# Vérifier un changement à l'exécution

## Lancer

Sur le poste, les configurations de [.claude/launch.json](../../launch.json) se démarrent par `preview_start` :

| Nom | Ports |
|---|---|
| `web`, `api`, `full` | 5173 et 4000 |
| `web-b`, `api-b`, `full-b` | 5273 et 4100, pour un second agent, même base `moviepicker_dev` |

Si un port est pris par une autre session, ne pas tuer son serveur : prendre la paire `-b`.

Compte de démonstration : `dev@test.local` / `DevTest123!`, par `POST /api/v1/auth/login` ou le bouton de connexion rapide de la page de connexion.

## Conteneur cloud

L'environnement « Movie Picker complet » installe .NET, les dépendances, Chromium, WebKit et l'image MongoDB, et ouvre la production, la recette, SonarCloud et TMDB. Si `dotnet --version` manque, le fil tourne sur un autre environnement : `apt-get install -y dotnet-sdk-10.0`, `pnpm install --frozen-lockfile`.

```bash
nohup dockerd > /tmp/dockerd.log 2>&1 &
pnpm dev:aspire
```

`dev:aspire` démarre MongoDB, l'API et le front, seed compris. Traces et journaux : `dnx aspire.cli otel traces api --format Json`, `dnx aspire.cli logs api`.

Pièce par pièce :

- **MongoDB** : `node scripts/mongo-replica-set.mjs --container mp-mongo --port 27017`. Sans replica set, toute écriture transactionnelle rend 500.
- **API** : variables de `e2e/apiServer.ts`, `ASPNETCORE_ENVIRONMENT=Development`, `MONGODB_URI='mongodb://127.0.0.1:27017/moviepicker_dev?directConnection=true'`, puis `dotnet run --project apps/api-dotnet/MoviePicker.Api --no-launch-profile`. De vrais résultats TMDB demandent `TMDB_READ_ACCESS_TOKEN`.
- **Front** : `VITE_API_URL=<API> pnpm --filter web exec vite --host localhost --port 5173`. Un seul serveur Vite à la fois.
- **Tests d'intégration** : `MONGODB_TEST_URI='mongodb://127.0.0.1:27017/?directConnection=true'`.

L'utilisateur ne voit pas ce conteneur : lui donner des captures ou une vidéo.

## iPhone, dans WebKit

Le Browser pane et `resize_window` ne montrent rien de Safari. Écrire un script Playwright jetable, hors du dépôt : `webkit.launch()`, contexte `devices['iPhone 13']`, connexion par `POST /api/v1/auth/login`, puis `localStorage` `mp.session-hint` à `1`. Une capture par écran mobile touché. Sur le poste, une fois : `pnpm exec playwright install webkit`.

Les passkeys se vérifient avec un authentificateur virtuel (CDP, `WebAuthn.addVirtualAuthenticator`), sur `http://localhost:5173` seulement.

## Browser pane et API sur un autre port

Le Browser pane bloque en silence un `fetch` authentifié vers une autre origine que celle attendue (« Failed to fetch »), même avec des en-têtes CORS corrects. Un parcours connecté ne s'y vérifie que si l'API répond à `VITE_API_URL`. Sinon, prendre Playwright ou l'API directement :

```bash
jar=$(mktemp)
curl -s -c "$jar" -X POST http://localhost:<port>/api/v1/auth/login \
  -H "Content-Type: application/json" -d '{"email":"dev@test.local","password":"DevTest123!"}'
curl -s -b "$jar" http://localhost:<port>/api/v1/<route> -w "\n%{http_code}\n"
```

## API isolée

Construire en Release évite le verrou d'un build Debug tenu par une autre session. Cette instance ne crée pas les comptes de démonstration, elle prend ceux de la base.

```bash
cd apps/api-dotnet && dotnet build MoviePicker.Api/MoviePicker.Api.csproj -c Release
ASPNETCORE_ENVIRONMENT=Development ASPNETCORE_URLS=http://localhost:<port> \
  dotnet run --project MoviePicker.Api -c Release --no-launch-profile
```

Une variable posée sur la commande remplace celle du `.env`. Pour répéter à blanc une fonctionnalité qui écrit chez un tiers (la création d'une issue GitHub), passer un `GITHUB_TOKEN` invalide et un dépôt inexistant.

## Après

Arrêter l'instance isolée qu'on a lancée, supprimer un `.env.local` temporaire et les entrées ajoutées à `launch.json`. Laisser allumés les serveurs que l'utilisateur va utiliser pour tester.
