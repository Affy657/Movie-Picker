---
paths:
  - "infra/firebase-hosting.json"
  - "apps/web/src/shared/api/client.ts"
  - "apps/api-dotnet/**/*{SessionCookie,CdnPublicPaths,FirebaseHostingRelay}*.cs"
  - "apps/api-dotnet/**/Auth*.cs"
---

# Session, cookies et Firebase Hosting

Safari plafonne à sept jours un cookie posé par un hôte dont l'adresse IP diffère de celle de la page, ce qui est le cas de `api.movie-picker.fr`. L'application joint donc l'API sous sa propre adresse, par la réécriture `/api/v1/**` de Hosting (`VITE_API_THROUGH_SITE`). WebKit sous Playwright ne reproduit pas ce plafond.

## Le cookie

- Hosting ne transmet qu'un seul cookie à Cloud Run : `__session`. Tout nouveau cookie lu par l'API passe par lui, ou par une route qui reste sur l'hôte de l'API.
- Il est posé pour le domaine que partagent le site et l'API (`SessionCookieDomain`) et pour le chemin `/api/v1`. Une route qui lit la session vit donc sous `/api/v1`.
- Le cookie de production atteint aussi la recette, dont le chemin finit par `/` pour partir en premier. `SessionCookieManager` garde la valeur que l'étape sait ouvrir.

## Ce qui reste sur `api.movie-picker.fr`

Ce qui dépend d'un autre cookie (connexion, double authentification, passkeys, appareil connu, autorisation d'un assistant, Google et GitHub), le flux temps réel d'une soirée, et toute requête qui peut dépasser 60 secondes, la limite de Hosting.

## Cache

- Les lectures publiques du catalogue passent par `/cdn/v1/<langue>/…` (`CdnPublicPaths`, `PUBLIC_CATALOG_READ`), sans cookie ni identifiant, pour que le CDN serve la même réponse à tous.
- Sous `/api` et `/cdn`, l'API décide du `Cache-Control`. Hosting n'en pose que sur ses propres fichiers.

L'adresse du client vient du dernier saut de `X-Forwarded-For` (`FirebaseHostingRelay`), sauf sur `/auth`, que le site ne relaie pas.
