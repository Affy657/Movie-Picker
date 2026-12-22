---
name: dev-feature
description: Mener une feature de la roadmap Movie Picker du cadrage à la mise en production. Déclenché avec « /dev-feature <nom> » ou « /dev-feature ticket N », où l'argument désigne une entrée du board de la roadmap.
---

# /dev-feature : une feature, du ticket à la production

`$ARGUMENTS` est le nom d'une entrée de la roadmap, ou « ticket N » : la N-ième de Prochainement, par rang croissant. Le board et ses écritures sont dans [references/roadmap-board.md](references/roadmap-board.md). Les règles du dépôt sont dans [AGENTS.md](../../../AGENTS.md).

## Contrat avec l'utilisateur

Il intervient trois fois au plus : **cadrage** si le ticket ne suffit pas, **maquette** si l'écran change, **test** de ce qui est produit. Entre ces points, tout s'enchaîne sans lui demander « je continue ? » ni « je livre ? ».

- À un **ARRÊT**, finir le message par la question et attendre sa réponse. Ne rien coder au-delà, surtout après une maquette. « Ok pour tout » vaut accord sur toutes les recommandations du message.
- **Son go au dernier arrêt vaut mise en production.** Le demander en toutes lettres (« réponds go prod »), parce que le mode auto refuse un push sur `master` et un déploiement sans phrase claire de lui. « Pars en autonomie », dit avant qu'il ait vu le résultat, ne vaut pas ce go.
- La revue de code a lieu avant qu'il teste. Du code modifié ensuite est revu de nouveau avant la fusion.

## 1. Préparer

- Trouver l'entrée sur le board. Prise ailleurs qu'en tête de Prochainement, le signaler sans s'arrêter. Introuvable, lister les entrées proches et demander. Une entrée rejetée ne se reprend que s'il la nomme.
- `git fetch origin`, puis une branche depuis `origin/master` : `feat/<slug>`, ou celle que la session impose. Conteneur ou worktree neuf : `pnpm install --frozen-lockfile`.
- Board : `work` à `en-cours`, avec le lien du fil.
- Lire le code de la zone et la feature la plus proche.

Dans un fil cloud, le conteneur peut disparaître : pousser la branche de travail à chaque étape, et noter en mémoire du projet les choix de l'utilisateur et l'état de la livraison.

## 2. Cadrer

Écrire un compte rendu fonctionnel, qui sert de contrat pour les tests et la maquette :

1. ce que fait la feature, vu de l'utilisateur, par rôle (hôte, participant, visiteur sans compte) ;
2. les cas à la marge et leur comportement : vide, limites et doublons, droits, soirée clôturée, action concurrente, panne réseau ou d'un service externe, mobile, français et anglais, données antérieures ; pour une route anonyme ou un lien public, ce qu'il expose et ce qui protège un quota externe ;
3. ce qui est hors périmètre ;
4. les critères d'acceptation, un par comportement, testables seuls.

Une entrée `L` ou `XL` se découpe en tranches utiles et livrables seules, la plus petite d'abord.

- Le ticket et le code tranchent tout : publier le compte rendu pour information et continuer.
- Il reste un choix produit ou plusieurs lectures : un seul message, le compte rendu puis une à trois questions, recommandation d'abord. **ARRÊT.**

## 3. Maquetter, si l'écran change

Sauter cette étape si le changement ne se voit pas, ou s'il a déjà fourni le rendu attendu.

- Page HTML autonome publiée en Artifact : fond sombre, accent bleu, bâtie sur les jetons et les composants réels, à partir de l'écran existant. Montrer l'avant et l'après pour une modification. Garder la source dans `/mnt/project-files/<slug>/`.
- Deux ou trois pistes (A, B, C) quand un choix est ouvert, avec une recommandation.
- PC et mobile, et les états qui comptent : vide, chargé, hôte et participant, cas à la marge.
- Libellés définitifs, courts et factuels.
- S'en tenir à ce qui est demandé : une idée en plus se propose en une ligne, elle ne se dessine pas.

Terminer par le lien et les points à trancher. **ARRÊT.** Itérer jusqu'à son choix ; « pars sur la solution choisie » veut dire coder.

## 4. Développer

Un critère d'acceptation à la fois, le test d'abord, au niveau le plus bas capable d'observer le cas : domaine ou use case, endpoint, hook ou composant, et Playwright seulement pour un parcours de plusieurs pages. L'ordre : API, `pnpm run openapi:sync`, front.

Tests ciblés seulement. Après un échec, relancer ce qui a échoué. Les pièges déjà payés sont dans [references/pitfalls.md](references/pitfalls.md), à relire avant de pousser.

## 5. Vérifier

Lancer l'application (`/verify`) et jouer chaque critère, sur PC et sur mobile, cas à la marge compris. Comparer à la maquette. Chercher le texte coupé, le mauvais centrage, le défilement horizontal, le thème sombre abîmé, les erreurs de console. Rejouer chaque écran mobile touché dans WebKit.

## 6. Revoir

1. `engineering:code-review` sur `git diff origin/master...HEAD`. Corriger les retours, un bug par un test qui le reproduit. Un retour jugé faux ou qui demande un choix produit va dans le message de l'arrêt.
2. `/security-review` en plus si la feature touche l'authentification, les droits, une route nouvelle ou anonyme, un lien public ou un service externe.
3. `pnpm run lint`, build .NET `-warnaserror` si l'API a changé, `pnpm run test:changed`.
4. Écrire la ligne du CHANGELOG sous `## [Non publié]`. Une dette repérée va dans `docs/technical-debt.md` ; dans un fil de projet, prévenir le coordinateur, qui la confie à un autre fil.
5. Committer et pousser la branche.

Quand la conversation est déjà longue ou le diff dépasse 1 500 lignes, confier la revue, la vérification à l'exécution et l'exploration large à des sous-agents. Leur donner la branche, la commande du diff, les fichiers à lire et ce qu'ils doivent rendre, sans leur souffler ce qu'on pense y trouver. Vérifier chaque constat dans le code avant de corriger.

## 7. Faire tester

Un message court : les adresses des serveurs laissés allumés en local, ou les captures PC et mobile et une vidéo du parcours dans le cloud ; ce qu'il faut regarder ; ce qui n'a pas pu être vérifié ; la version qui partira. Dernière ligne : « Réponds go prod quand c'est bon. » **ARRÊT.**

Un problème signalé : test, correction, revue du delta, nouvelles captures, nouvel arrêt.

## 8. Livrer

Dès le go, sans autre question :

1. `git fetch origin`, `git switch -c integrate/<slug> origin/master`, `git merge --no-ff <branche>`. Conflit sur le CHANGELOG : garder les deux côtés. Conflit sur `docs/roadmap.md` : n'importe quel côté, il se régénère.
2. Revoir le code que la fusion a changé.
3. Board : ticket en `livre` (ou réécrit sur ce qui reste, pour une tranche), puis photo de la roadmap, puis `pnpm run release`. Committer le tout en `chore(release): X.Y.Z`.
4. `git push origin HEAD:master`. Refusé parce que `master` a bougé : refaire l'intégration et `release` depuis la nouvelle tête, sans empiler deux commits de version.
5. Suivre `ci-cd.yml` jusqu'au bout. Rouge : corriger avant toute autre chose, test d'abord.

Les livraisons sont en flux continu : ni gel de `master`, ni attente qu'un autre fil ait fini.

## 9. Mettre en production

Si un fil du projet tient les mises en production (mémoire du projet), le prévenir avec le SHA et la version : il déploie. Sinon :

1. Noter la release servie, cible d'un retour arrière. Migration, secret ou infra dans le lot : `engineering:deploy-checklist`.
2. Lancer la recette, puis la production une fois la recette vérifiée (commandes dans AGENTS.md). Suivre chaque run jusqu'à `deploy-guard` vert : un job en `skipped` veut dire que rien n'est parti. Un Chrome de Lighthouse qui ne démarre pas ou une coupure réseau : relancer les jobs en échec.
3. Vérifier que `publish-release` a créé le tag et qu'aucune issue Sentry nouvelle n'apparaît sur cette release. Une régression : retour arrière, puis le dire.

## 10. Clore

- Board : `work` à `livre`, avec la version. Prochainement sous trois entrées : proposer la suivante, sans la monter soi-même.
- Mémoire du projet : les choix produit à respecter plus tard. Un piège durable va dans `references/pitfalls.md` ou dans `.claude/rules/`.
- Message final : la version en ligne, le lien de sa release, ce qui reste.

## Skills utiles

| Moment | Skill |
|---|---|
| Ticket flou | `product-management:product-brainstorming` |
| Maquette | `frontend-design:frontend-design`, `design:ux-copy`, `design:design-critique`, `design:accessibility-review` ; `dataviz` pour un graphique |
| Choix d'architecture | `engineering:architecture` |
| Bug sans cause évidente | `engineering:debug` |

Un skill absent de la session se remplace par sa démarche, sans bloquer.
