---
paths:
  - "apps/web/src/**/*.test.{ts,tsx}"
  - "apps/web/src/mocks/**"
  - "apps/web/src/test-utils/**"
  - "apps/web/src/test-setup.ts"
---

# Tests du front

- Une réponse simulée passe par `apiJson<'XResponse'>(payload)` ou `apiErrorJson(status, reason, params)` (`src/mocks/apiJson.ts`), pour que `tsc` casse quand le contrat bouge. Sans corps : `new HttpResponse(null, { status })`.
- Un seul serveur MSW, celui de `src/mocks/server.ts`, que `test-setup.ts` démarre et remet à zéro. Un fichier pose ses réponses de base par `setBaseHandlers(...)` au niveau du module, un test les siennes par `server.use(...)`. Pas de `setupServer`.
- Une requête sans réponse simulée fait échouer le test. Celles que la coquille émet partout ont une réponse neutre dans `ambientHandlers.ts` ; un test qui en regarde une la déclare lui-même.
- Les champs qu'un test ne regarde pas viennent des constructeurs de `src/test-utils/` (`buildUserProfile`, `buildEventDetail`…) ou des fonctions de `handlers.ts`, pas d'une réponse partielle.
- Les faux de `handlers.ts` n'ont aucune règle métier : un test qui attend un refus le déclare.
- `getByRole(..., { name })` compare au caractère près, espace insécable comprise. `getByText`, `toHaveTextContent` et Playwright normalisent les blancs : y laisser l'espace ordinaire.
