# AGENTS.md

Règles du dépôt pour tout agent. Ce fichier porte ce qui vaut partout ; le détail d'une zone est dans `.claude/rules/`. Claude Code charge ces fichiers seul quand il lit un fichier de la zone. Un autre agent, ou une modification faite au shell, les ouvre avant de toucher à la zone.

| Avant de toucher à | Lire |
|---|---|
| un composant, du CSS, un écran | `.claude/rules/web-interface.md` |
| un écran mobile, une API navigateur récente | `.claude/rules/web-safari.md` |
| les imports du front, un type de réponse, un appel à l'API | `.claude/rules/web-structure.md` |
| un test du front | `.claude/rules/web-tests.md` |
| une route du front, le build, le prérendu, la CSP, la carte des assistants | `.claude/rules/web-build.md` |
| un texte affiché, un e-mail, une notification, une erreur métier | `.claude/rules/user-facing-text.md` |
| un contrôleur, un handler, un DTO | `.claude/rules/api.md` |
| une écriture en base, un repository, un index | `.claude/rules/api-data.md` |
| une migration, un retrait daté, le trousseau de clés | `.claude/rules/data-migrations.md` |
| un appel à un service tiers | `.claude/rules/api-outbound.md` |
| le cookie de session, un cookie, le cache, Firebase Hosting | `.claude/rules/session-and-hosting.md` |
| un workflow, un déploiement, une version, un outil épinglé | `.claude/rules/ci-and-deploy.md` |
| Terraform, l'IAM, un secret | `.claude/rules/infra.md` |
| une porte de qualité, un seuil, SonarCloud | `.claude/rules/quality-gates.md` |

## Projet

Movie Picker organise des soirées ciné entre amis. Projet solo, dépôt public, en production. Monorepo pnpm et Turbo : `apps/web` (Vite, React, TypeScript), `apps/api-dotnet` (.NET, MongoDB), `infra/terraform` (GCP). `archive/mobile` est une ancienne application, à laisser telle quelle.

## Langue

- **En anglais** : code, identifiants, noms de fichiers et de tests, messages des scripts, des workflows, des journaux et des exceptions, commits, pull requests.
- **En français** : `docs/`, `README.md`, `CHANGELOG.md`, `AGENTS.md`, `infra/README.md`, `.claude/`, les gabarits d'issue, et les échanges avec l'utilisateur.
- **L'interface** existe en français et en anglais, par `apps/web/src/shared/i18n/locales/`. Aucune chaîne affichée n'est écrite dans un composant.
- Le français qui reste dans le code est du contenu produit (données de seed, tables `fr`/`en`, `ServerCopy.cs`, libellés que les tests cherchent) : ne pas le traduire.

Typographie, dans la documentation comme dans l'interface : ni tiret cadratin ni demi-cadratin en ponctuation, pas de point médian, pas de flèche pour dire « vers » ou « puis » (elle reste admise pour une arête de graphe). Un chemin dans une interface s'écrit `Settings / Environments`.

## Code

- **Aucun commentaire**, JSDoc et `///` compris : le nom et la structure portent l'intention. Seules exceptions, les directives (`@ts-expect-error`, `eslint-disable-*`, `prettier-ignore`, shebang, en-tête de licence) et les commentaires des scripts et des workflows, en anglais.
- **Le test avant le code**, pour une fonctionnalité comme pour un correctif. Sur un bug, le test reproduit d'abord le symptôme : sinon rien ne prouve que la cause est traitée.
- Réutiliser ce qui existe avant d'écrire du neuf, et modifier un fichier avant d'en créer un.

## Vérifier

La CI de `master` (`ci-cd.yml`) est la porte, pas le poste. Avant un push, lancer seulement ce qui porte sur le changement :

```
pnpm run test:changed                         # tests front touchés par le diff
pnpm --filter web exec tsc --noEmit
pnpm exec eslint <fichiers>
dotnet test --filter <classe>
```

Le hook pre-push joue `pnpm run check:static` ; ne jamais le contourner. `pnpm run verify:local` rejoue toute la chaîne en une demi-heure : seulement à la demande de l'utilisateur, ou pour reproduire un échec de CI.

Après un push sur `master`, suivre le run jusqu'au bout, job `sonar` compris. S'il est rouge, le corriger passe avant le reste. Ne dire « vert » que d'un run vu vert.

## Livrer

1. Branche courte tirée de `origin/master`. Une entrée `L` ou `XL` se découpe en tranches livrables seules.
2. Un changement que l'utilisateur peut constater ajoute sa ligne sous `## [Non publié]` de `CHANGELOG.md`, écrite pour lui et sans détail technique : la page « Journal des versions » affiche ce fichier.
3. Branche d'intégration depuis `origin/master` à jour, `git merge --no-ff`, puis `pnpm run release`, qui déduit la version (`Added` donne une mineure, le reste un correctif, une section vide aucune version ; la majeure est une décision de l'utilisateur). Committer en `chore(release): X.Y.Z`.
4. `git push origin HEAD:master`. Pas de pull request, sauf demande.

Commits en Conventional Commits, `type(scope): subject`, impératif présent, sans majuscule ni point final. Le corps dit pourquoi et cite les identifiants en jeu (`DEBT-027`, `C10`).

Les tags `vX.Y.Z` et les releases GitHub naissent en production, par `deploy.yml` : ne pas en créer ni en modifier.

## Déployer

**Pousser sur `master` ne déploie rien.** « Envoie sur master » veut dire push et CI. Ne lancer `deploy.yml` que si l'utilisateur demande la mise en production ; seuls le go final de `/dev-feature` et une passe `/auto-maintenance` valent aussi cette demande. Quand une session pousse sans déployer, le dire en fin de tâche.

```
gh workflow run deploy.yml --ref master -f stage=staging -f target=all
gh workflow run deploy.yml --ref master -f stage=production -f target=all
```

La production refuse un commit dont la CI n'est pas verte ou que la recette ne sert pas. Les livraisons partent en flux continu, sans gel de `master` ni lot à attendre.

Retour arrière, le front d'abord, puis l'API, avec `stage=staging` pour répéter :

```
gh workflow run rollback-front.yml --ref master -f stage=production
gh workflow run rollback.yml --ref master -f stage=production -f release=<sha>
```

Ne jamais ramener l'API avant la 1.69.1 : elle ne lit pas le trousseau de clés scellé, tout le monde serait déconnecté.

## Compatible avec la version d'avant

L'API part avant le front, les migrations tournent pendant que l'ancienne révision sert encore, et un service worker garde un ancien front plusieurs jours. Donc l'API N sert le front N-1 : une route ou un champ qu'il lit ne disparaît pas, un champ ajouté à une requête reste optionnel, une migration ne fait qu'ajouter. Un retrait attend sa date dans l'échéancier (`data-migrations.md`).

## Qualité et dette

- `master` reste à zéro issue SonarCloud, A partout et 0 % de duplication. Une issue se corrige dans le code, jamais en la classant dans l'interface.
- Une porte ou un seuil qui échoue se corrige à la source. Ne pas désactiver un test, baisser un seuil ou ajouter une exemption pour passer.
- Une dette constatée va dans `docs/technical-debt.md`. Lire ses sections « Contraintes » et « Impasses » avant d'optimiser le front ou de toucher au déploiement.
- Le dépôt est public : ni secret, ni identifiant de projet GCP ou de bucket, ni donnée personnelle dans un fichier versionné.
- Les contributions externes sont refusées. Chaque job d'entrée de `ci-cd.yml` garde sa condition `head.repo.fork != true`.

## Documentation

| Fichier | Contenu |
|---|---|
| `docs/development.md` | installation, scripts, tests, pièges de l'environnement local |
| `docs/design-system.md` | primitives (props, états, accessibilité) et jetons ; à jour dans le même commit que le composant |
| `docs/access-matrix.md` | qui a le droit de faire quoi, route par route ; les tests d'intégration le lisent et le rejouent |
| `docs/adr/` | décisions d'architecture ; une décision qui change donne un nouvel ADR, l'ancien passe à « Remplacée par » |
| `docs/technical-debt.md` | dette, contraintes, impasses |
| `docs/audits/` | un fichier par audit ; un constat corrigé reçoit `Corrigé en <version>` |
| `docs/roadmap.md` | photo générée du board de la roadmap, qui est la seule source : ne pas l'éditer (procédure dans `/dev-feature`) |
| `design/mockups/README.md` | maquettes des écrans |

La page `/tech` affiche `TECH_PAGE_LAST_UPDATE` (`apps/web/src/app/pages/tech/lastUpdate.ts`), la date de dernière relecture du dossier. Ne la changer qu'après une vraie relecture.

## Procédures et accès

Skills du dépôt : `/dev-feature` (cycle complet d'une feature), `/verify` (lancer l'application et constater un changement), `/weekly-maintenance`, `/auto-maintenance` (sans aucun go, à la main seulement), `/demo-video`.

| Service | Accès |
|---|---|
| GitHub | `gh` |
| GCP | `gcloud`, en lecture ; les écritures sont refusées à l'agent, les demander à l'utilisateur |
| SonarCloud | `pnpm run check:sonar`, par l'API publique |
| Sentry, PostHog, Resend | connecteurs |
| MongoDB | MCP `mongodb` sur la base `moviepicker_dev`, monté sur le checkout principal et pas dans un worktree |

## Tenir ces fichiers à jour

Une règle s'écrit une seule fois, à l'endroit le plus précis, au présent, avec sa raison. L'histoire d'un incident va dans le commit, une mesure dans `docs/`. Ce qu'une porte refuse déjà avec un message clair n'a pas à être recopié. Garder ce fichier sous 200 lignes ; `CLAUDE.md` ne fait que l'importer.
