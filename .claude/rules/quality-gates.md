---
paths:
  - "eslint.config.mjs"
  - "apps/web/vitest.config.ts"
  - "apps/api-dotnet/{.editorconfig,stryker-config.json,*.runsettings}"
  - "configs/**"
  - "scripts/architecture/**"
  - "scripts/{check-architecture,check-sonar,check-api-coverage,check-mongo-coverage,check-mutation-score,sonar-gate-report,eslint-sonar-a11y,test-api-mongo,test-api-mutation,e2e-local}.mjs"
  - "e2e/**"
---

# Portes de qualité

## Architecture

`pnpm run check:architecture` ouvre `check:static`. Les règles vivent dans `scripts/architecture/`, un module par famille. Une règle nouvelle arrive avec un cas qui échoue et un cas qui passe dans le `*.test.mjs` voisin. Une exemption se déclare dans la liste du module avec sa raison, et une exemption devenue inutile fait échouer la porte. Les modules CSS lus par crochets (`styles[variable]`) sont exclus et listés dans la sortie.

## SonarCloud

Le job `sonar` lit la branche entière, pas seulement le nouveau code : aucune issue ouverte, acceptée ou classée faux positif, aucun hotspot à revoir, A partout, 0 % de duplication, couverture au moins égale à `COVERAGE_FLOOR` (`scripts/check-sonar.mjs`). `pnpm run check:sonar` lit la dernière analyse, `--branch` ou `--pull-request` une autre.

- La plupart des règles tournent avant le push : SonarJS et ses reprises d'autres extensions dans `pnpm run lint` (`eslint.config.mjs`), `SonarAnalyzer.CSharp` dans le build `-warnaserror`.
- N'existent qu'en CI les règles C# à exécution symbolique (S2259, S2583, S2589) et quelques règles récentes. Les pièges connus sont dans `.claude/skills/dev-feature/references/pitfalls.md`.
- Si la CI relève des issues C# sur du code ancien, comparer la version du plugin `csharpenterprise` dans son journal à celle de `SonarAnalyzer.CSharp` et monter le paquet : le build les reproduit alors.
- Une règle C# qui ne peut pas s'appliquer (HMAC-SHA1 imposé par une norme) se désactive pour un seul fichier dans `.editorconfig`. Une règle ESLint reprise qui signale du code que SonarCloud accepte sort de la configuration.

## Couverture et mutation

Un plancher se relève quand la mesure le dépasse, et ne se baisse pas. Ils sont écrits à un seul endroit chacun : front dans `apps/web/vitest.config.ts` (un pour `src/`, un pour `tooling/`), API dans le job `test-api`, adaptateurs Mongo dans `scripts/check-mongo-coverage.mjs`, mutation du domaine dans `apps/api-dotnet/stryker-config.json`.

`mutation.yml` joue Stryker sur `Domain/` chaque lundi ; près d'une heure, trop pour chaque commit. Une autre zone se mesure à la main : `pnpm run test:api:mutation -- --mutate "<motif>"`.

## Tests sur une vraie base

- `pnpm run test:api:mongo` est le seul chemin qui exécute les adaptateurs Mongo et les transactions.
- `pnpm run test:e2e:local` joue Playwright contre une API de test en Release sur le port 5010, base `moviepicker_e2e` vidée avant chaque run. Une base passée par `E2E_MONGODB_URI` n'est jamais vidée.
- `scripts/mongo-replica-set.mjs` est le seul code qui démarre MongoDB pour les tests, et porte l'image épinglée.
- Les documents semés par `scripts/mongo-tests/` n'emploient que des champs déclarés par les classes `*Document`.
