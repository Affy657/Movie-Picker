---
paths:
  - "apps/web/src/**/*.{ts,tsx}"
---

# Structure du front

- `shared/` n'importe aucune feature. `features/` et `shared/` n'importent pas `app/`, hors `APP_MODULES_BELOW_APP`. Aucun cycle, `import()` compris.
- Le graphe des features est décrit dans `scripts/architecture/featureEdges.mjs` : une feature nouvelle s'y déclare avant son premier import. Ce qui sert plusieurs features vit dans la plus basse qui en a besoin, ou dans `shared/`. Une page qui compose plusieurs features vit dans `app/pages/`.
- Un type de réponse est un alias du contrat, `ApiSchemas['XResponse']` (`shared/api/contract.ts`). Seul un modèle que le front assemble s'écrit en `Pick`, `Omit` ou `Partial` du schéma. Une route passe par `apiPath` ou `fetchApi`, typés sur le contrat.
- Une erreur de l'API s'affiche par `apiErrors.<code>` des locales, le message du serveur n'est qu'un repli.
- TanStack Query : `queryClient.query(...)`, pas `prefetchQuery`, `fetchQuery` ni `ensureQueryData`, dépréciés. Un formulaire prend `SubmitEvent`, pas `FormEvent`.
