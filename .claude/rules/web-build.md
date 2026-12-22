---
paths:
  - "apps/web/index.html"
  - "apps/web/vite.config.ts"
  - "apps/web/scripts/**"
  - "apps/web/mcp-app/**"
  - "apps/web/src/mcpApp/**"
  - "apps/web/src/app/{App.tsx,routes.ts,prerenderRoutes.ts}"
  - "apps/web/src/shared/utils/contentSecurityPolicy.ts"
  - "infra/firebase-hosting.json"
  - "apps/api-dotnet/**/*Csp*.cs"
  - "apps/api-dotnet/**/Assistants/**"
---

# Routes, prérendu, CSP et carte des assistants

## Route nouvelle

Elle gagne sa réécriture vers `/index.html` dans `infra/firebase-hosting.json` dans le même commit : Hosting n'a pas de repli, un chemin inconnu reçoit `404.html`.

## Prérendu

`apps/web/scripts/prerender.mjs` fige les routes de `PRERENDERED_ROUTES` sans jamais toucher le réseau : une page qui interroge l'API livre son titre et son état de chargement.

- Chaque route a son entrée dans `PRERENDERED_ROUTE_CHUNKS`. Une route en `noindex` se déclare dans `PRERENDERED_FOR_FIRST_PAINT_ONLY`, pour qu'un `noindex` posé par erreur sur une page à indexer reste visible.
- La page d'accueil n'est pas prérendue : le titre peint dans la coquille de démarrage est son élément LCP (contrainte C2 de `docs/technical-debt.md`). Ce que le prérendu casse en silence est la contrainte C15.

## CSP

`contentSecurityPolicy.ts` est la seule liste des origines autorisées : y ajouter une origine nouvelle, pas dans `firebase-hosting.json`. Il en sort une politique appliquée, en `<meta>`, et une plus stricte en `Report-Only`, posée en en-tête par `scripts/security-headers.mjs`.

Les rapports passent par `POST /api/v1/csp-reports`, pas directement par Sentry : ils portent l'adresse de la page, donc des jetons d'invitation, `code` et `state`. La route est anonyme. Tout ce que l'appelant écrit est rangé dans une liste fermée avant de devenir une étiquette, ce qui borne le quota Sentry.

Quand les rapports se taisent, la politique stricte remplace la `<meta>`.

## Carte affichée dans Claude et ChatGPT

La ressource `ui://movie-picker/app.html` est une page autonome : code dans `src/mcpApp/`, gabarit et feuille dans `mcp-app/`, qui lit les couleurs de l'hôte et non nos jetons. `pnpm --filter web build:mcp-app` écrit le HTML embarqué dans l'API, à committer avec ses sources. `check:mcp-app` échoue s'il a dérivé ; une montée de Vite peut suffire.
