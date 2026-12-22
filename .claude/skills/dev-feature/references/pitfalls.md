# Pièges déjà payés

Ce que le poste ne signale pas, ou signale tard. En ajouter un quand il a coûté un aller-retour de CI, en retirer un quand une porte locale le voit.

## Sonar, front

- S3776, complexité : sortir des fonctions.
- S6478 : une prop qui reçoit une fonction rendant du JSX commence par `render`.
- `role="status"` et `role="group"` écrits à la main : `<output>` et `<fieldset>`.
- S7781 : `replaceAll` avec une chaîne, pas une regex globale.
- S5976 : trois tests de même forme deviennent un `it.each`.
- S5906 : `toHaveLength`, pas `.length).toBe`.
- S6825 : pas d'`aria-hidden` sur un `<canvas>` ou un élément focalisable.
- S7718 : le paramètre d'un `catch` se nomme `error_`.
- S7747 : pas de copie inutile, comme `[...map.values()]` dans un `for…of`.
- S7761 : `element.dataset.x`, pas `setAttribute('data-x')`.
- S6479 : pas d'index de tableau dans une `key`.
- S6754 : le setter d'un `useState` se nomme `set` suivi du nom de l'état.
- S7765 : `.includes(v)`, pas `.some((x) => x === v)`.
- S3863 : un seul import par module.
- S1874 : ni `prefetchQuery`, ni `fetchQuery`, ni `ensureQueryData` (prendre `queryClient.query`), ni `FormEvent` (prendre `SubmitEvent`).
- Duplication : une liste de blocs de même forme compte. Écrire un objet indexé par identifiant.

## Sonar et analyseurs, API

- S1192 (littéral répété) et `text:S6389` (caractère bidirectionnel) touchent aussi les tests.
- S5146 : une redirection se construit depuis une valeur connue, pas depuis l'entrée.
- CA2026 : `JsonElement.Parse`, pas `JsonDocument.Parse(...).RootElement`.
- xUnit1044 : une `TheoryData` ne porte que des types sérialisables.

## Tests

- Un champ requis ajouté à une réponse s'ajoute aussi à `scripts/lighthouse-stub.mjs`, sinon `test:scripts` casse le pre-push.
- Plusieurs tests d'intégration ont leur propre faux de `ITmdbMovieSearch` : les compléter à chaque méthode ajoutée.
- Une passkey ne se teste pas en E2E sur `127.0.0.1` : le RP ID est `localhost`.
- `dotnet test` pendant que l'API de dev tourne échoue sur le binaire verrouillé (MSB3027) : arrêter l'API avant.
- `pnpm run test:e2e:local -- x.spec.ts` joue toute la suite : appeler `node scripts/e2e-local.mjs x.spec.ts`.
- Une inscription de test en recette prend une adresse `delivered+<tag>@resend.dev`, puis `DELETE /api/v1/auth/me`.
- Un conteneur Mongo de test qui se fige : `docker restart movie-picker-mongo-test`.

## Git

- Dépôt superficiel, « unrelated histories » ou `test:changed` sans base : `git fetch --deepen=200 origin master`.
- Conteneur cloud, « empty ident name » : donner à `GIT_AUTHOR_NAME` et `GIT_COMMITTER_NAME` le nom qui signe `master`. Ne pas les effacer : le commit sortirait signé « Claude », qui ne figure qu'en `Co-Authored-By`.
- Un numéro d'ADR ou de dette peut être pris entre-temps sur `master` : le vérifier à la fusion.
