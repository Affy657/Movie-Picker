---
name: weekly-maintenance
description: Passe de maintenance accompagnée de Movie Picker, avec le go de l'utilisateur à chaque porte. PR Dependabot, alertes de sécurité, SonarCloud, Sentry, Google Cloud, MongoDB Atlas, Lighthouse, puis contrôle de la production. Déclenché avec « /weekly-maintenance ».
---

# /weekly-maintenance : passe de maintenance accompagnée

Règles du dépôt : [AGENTS.md](../../../AGENTS.md). Commandes de chaque source : [references/commands.md](references/commands.md).

- Les PR Dependabot vertes et mineures se mergent directement sur `master`, une fois le rapport validé.
- Tout le reste vit sur une branche unique, `chore/maintenance-<AAAA-MM-JJ>`, créée après ces merges, et part en une PR.
- Rien de ce qui est écrit pendant la passe ne va sur `master` ni en production sans le go de l'utilisateur.

Les bug reports se listent et se priorisent ; les traiter relève de `/dev-feature`.

La lancer depuis `C:\dev\movie-picker` : le MCP `mongodb` n'est pas monté dans un worktree. La même passe sans aucun go est [/auto-maintenance](../auto-maintenance/SKILL.md).

## 1. Collecter

Sources indépendantes, à interroger en parallèle.

1. **PR Dependabot ouvertes.** Elles sont mensuelles et groupées, donc souvent absentes. Lire le corps pour la liste des montées : une PR groupée peut cacher une majeure.
2. **Alertes de sécurité GitHub**, Dependabot et CodeQL, sans recompter celles qu'une PR ouverte couvre.
3. **SonarCloud.** Regarder d'abord la date de la dernière analyse : plus ancienne que le dernier commit de `master`, elle est le premier point à traiter, et le vert affiché ne veut rien dire.
4. **Sentry**, issues non résolues des 7 derniers jours, par utilisateurs touchés. « Content security policy violation » sur une ressource du site ou d'un service connu : une origine manque dans `contentSecurityPolicy.ts`. Le bruit (extension, réseau coupé, robot) se mute.
5. **Google Cloud** : trafic par classe de code, latence, erreurs des journaux, révision active. Une erreur des journaux absente de Sentry signale un trou d'instrumentation.
6. **MongoDB Atlas** : alertes, disque, et surtout le Performance Advisor, seul à signaler un index manquant.
7. **Socle** : certificat, domaines, dernier statut des workflows planifiés, `pnpm run check:tools`, `pnpm run check:iam`. Rien d'autre ne montre leurs pannes.
8. **Lighthouse** : les scores du dernier déploiement, avec leur date. `accessibility` et `best-practices` sont à 100, sans marge.
9. **Retours et production** : issues `user-feedback`, trois derniers runs de `master`, écart entre `master` et ce que la production sert. Une livraison restée en route se traite en premier. Une idée reçue se propose comme ticket du backlog.

## 2. Rapporter

Une ligne par source, même sans rien à dire. Puis ce qui se merge tout de suite, le contenu prévu de la branche dans son ordre, et ce qui est signalé sans être traité, avec la raison. Si tout ne tient pas dans la passe, le dire avec un nombre et proposer où couper.

**ARRÊT : attendre le go.**

## 3. Merger les PR Dependabot

Une PR se merge si elle est mergeable, si tous ses checks sont verts et si elle ne contient que du patch et du mineur. Les autres basculent dans la branche. Puis mettre `master` à jour et créer la branche.

## 4. Travailler sur la branche

Dans l'ordre : issues SonarCloud, erreurs Sentry de notre code avec un test qui les reproduit, montées restantes une à la fois après lecture de leurs changements incompatibles.

Une issue SonarCloud se corrige dans le code, y compris quand elle paraît fausse : l'accepter ou la classer dans l'interface la fait compter comme ouverte. Commits séparés par nature (`fix(sonar):`, `fix(sentry):`, `chore(deps):`).

## 5. Ouvrir la PR

Corps : ce qui est corrigé par source, ce qui est laissé. Attendre des checks verts. Un correctif que l'utilisateur constate a sa ligne au CHANGELOG et sa version (`pnpm run release`) ; une montée ou une issue SonarCloud n'en a pas.

**ARRÊT : attendre le go avant de merger.**

## 6. Déployer

Une fois la CI du commit de merge verte. **ARRÊT : attendre le go**, puis recette et production, commandes dans AGENTS.md.

## 7. Vérifier le déploiement

Un run vert ne suffit pas :

1. `deploy-guard` est vert : il attrape une cible demandée qui n'est pas partie.
2. Aucun job de déploiement n'est en `skipped`. Un job `lighthouse` ou `image` rouge laisse la production périmée sans que le run paraisse en échec.
3. La production sert le SHA de `master` : image de la révision Cloud Run active, et étape « domaine public + version servie » de `verify-front`. Une release Sentry absente ne prouve rien.
4. Rien de neuf dans l'heure qui suit : issues Sentry apparues, journaux `severity>=ERROR`, part de 5xx.

Un point qui échoue : ne pas annoncer un déploiement réussi, dire lequel, et proposer une relance ou un retour arrière.

## 8. Clore

Ce qui est en production avec son SHA, l'état de SonarCloud et la date de l'analyse, ce que les métriques montrent, ce qui reste et pourquoi. Une contrainte découverte s'écrit dans `.claude/rules/` ou dans `docs/technical-debt.md`.
