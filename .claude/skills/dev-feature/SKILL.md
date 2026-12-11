---
name: dev-feature
description: Flow de dev complet d'une feature roadmap Movie Picker, de la lecture du scope à la mise en production. Déclenché avec « /dev-feature <nom de la feature> ». L'argument est le nom (ou un extrait) d'une feature présente dans la roadmap (board de la roadmap, photo dans docs/roadmap.md).
---

# /dev-feature : flow de dev d'une feature

Orchestre le cycle complet d'une feature, du ticket à la production, en flux continu : une branche courte partie de `master`, fusionnée et mise en ligne le jour où la feature est prête, avec sa propre version. L'argument `$ARGUMENTS` est le nom de la feature, ou « ticket N » qui désigne la N-ième entrée de Prochainement sur le board de la roadmap (§ Board de la roadmap), par rang croissant.

Les règles de style et de workflow du dépôt (zéro commentaire, TDD, CI de master comme porte, jamais skip les hooks, langues) sont dans [AGENTS.md](../../../AGENTS.md) : les respecter, ne pas les redéfinir ici.

## Principes

- **L'utilisateur intervient trois fois au plus**, et seulement quand c'est utile : cadrage (si le ticket ne suffit pas), maquette (si l'écran change), test de ce qui a été produit. Tout le reste s'enchaîne sans lui demander : plan de tests, dev, vérifications, revue, corrections, fusion, version, CI, recette, production, mise à jour de la roadmap et du board. Ne jamais demander « je livre ? » ni « je continue ? » entre deux étapes automatiques.
- Chaque **ARRÊT** est un vrai arrêt : terminer le message par la question, ne rien coder au-delà, reprendre à sa réponse. Une réponse globale (« ok pour tout », « vas-y ») vaut validation de toutes les recommandations du message.
- **Le go de l'arrêt 3 vaut mise en production.** Le demander sous une forme écrite explicite (« réponds go prod »), parce que le mode auto refuse le push sur `master` et le déploiement sans phrase claire de l'utilisateur dans la conversation. « Pars en autonomie » ou « envoie ce qui est fini », dits avant qu'il ait vu la feature finie, ne valent pas ce go.
- **Le test est écrit avant le code**, d'après les critères d'acceptation du compte rendu.
- **Aucune revue n'arrive après le go** : la revue complète a lieu avant l'arrêt 3, et tout code modifié après elle est revu à nouveau avant la fusion.
- **Utiliser le bon skill au bon moment**, tableau en fin de fichier. Un skill absent de la session se remplace par sa démarche, décrite ici, sans bloquer.

### Où tourne la session

Le flow est le même partout, seuls les moyens changent :

| | Poste local (`C:\dev\movie-picker`) | Fil de projet dans le cloud |
|---|---|---|
| Lancer l'app | `.claude/launch.json` par `preview_start`, voir `/verify` | `/verify` § Conteneur cloud (Mongo en replica set à lancer) |
| Voir l'app | Browser pane (Chromium) + Playwright WebKit pour l'iPhone | Playwright Chromium seul, captures et vidéo |
| Ce que l'utilisateur teste | les serveurs de dev laissés allumés | les captures et la vidéo du dossier partagé du projet |
| Maquettes, captures | Artifact + fichiers dans le dépôt ignorés | Artifact + `/mnt/project-files/<slug>/` |
| Prod et recette | joignables (`/health/ready`, `<meta name="release">`) | injoignables (proxy) : vérifier par les jobs de `deploy.yml` et la release GitHub |
| SonarCloud | `pnpm run check:sonar` | injoignable : étape « failing conditions detail » du job `sonar` |
| GitHub | `gh` complet | `gh api` (REST) seulement : `actions/workflows/<f>/dispatches`, `actions/runs/<id>`, `rerun-failed-jobs` |
| Attendre (CI, déploiement, autre livraison) | `gh run watch` en tâche de fond, `Monitor` | rappel programmé (`send_later`) ou `Monitor`, jamais de boucle `sleep` |
| Board de la roadmap | `ArtifactData` s'il est là, sinon la photo `docs/roadmap.md` d'`origin/master` en lecture seule | outils `db_*` du serveur `claude-artifacts` |

Dans un fil cloud, le conteneur peut être recyclé à tout moment : pousser la branche de travail de la session (`claude/...`) à chaque étape franchie, et écrire en mémoire du projet ce qu'un fil suivant devrait savoir (choix de l'utilisateur, liens des maquettes, état de la livraison).

### Contexte chargé ou grosse feature : sous-agents

Une conversation trop pleine fait perdre des détails, et un résumé automatique (compact) en perd davantage : c'est là que naissent les erreurs. Le skill ne peut pas lancer `/compact` lui-même, il économise donc le contexte en confiant le travail lourd à des sous-agents (outil `Agent`) dès que l'un de ces signaux apparaît :

- la conversation a déjà été résumée une fois, ou elle a traversé beaucoup de lectures de fichiers et d'allers-retours ;
- la feature est grosse : entrée `L` ou `XL`, ou diff de plus de 1 500 lignes environ depuis `origin/master`.

Ce qui part alors en sous-agents :

- **la revue de code** (étape 6, et la revue d'un delta aux étapes 7 et 8) : un sous-agent par revue, lancés en parallèle (`engineering:code-review`, et `/security-review` quand il s'applique), chacun avec la branche, la commande du diff (`git diff origin/master...HEAD`), le compte rendu fonctionnel et AGENTS.md à lire, sans lui souffler ce qu'on pense y trouver. Il renvoie une liste de constats (fichier, ligne, gravité, scénario d'échec). La conversation principale vérifie chaque constat dans le code avant de le corriger : un sous-agent peut se tromper avec assurance ;
- **la vérification à l'exécution et les captures** (étape 5, et celles de l'étape 7) : un sous-agent lance l'app (`/verify`), joue les critères d'acceptation sur PC et mobile, enregistre captures et vidéo dans le dossier partagé, et renvoie les écarts trouvés et les chemins des fichiers ;
- **l'exploration du code** au cadrage, quand la zone touchée est large : un sous-agent `Explore` qui renvoie les fichiers et les briques existantes à réutiliser.

Les corrections restent dans la conversation principale, qui garde le fil de la feature. Un sous-agent ne connaît que son brief : y mettre le chemin du dépôt, la branche, les fichiers à lire, ce qu'il doit rendre, et pour le dossier partagé du projet le chemin avec sa barre finale (`/mnt/project-files/<slug>/`).

Après un résumé automatique, avant de reprendre : relire ce skill, le compte rendu fonctionnel (ou la mémoire du projet), `git log` et `git diff --stat` de la branche, plutôt que se fier au résumé.

## Étape 1. Préparer

- Chercher `$ARGUMENTS` sur le board (§ Board de la roadmap), à défaut dans `docs/roadmap.md` d'`origin/master` : En cours et Prochainement d'abord, puis le backlog et En pause. Une entrée prise ailleurs qu'en tête de Prochainement se signale à l'utilisateur (l'ordre est le sien), sans s'arrêter ; une entrée Rejetée ne se reprend que s'il la nomme. Rien ne correspond : lister les entrées approchantes et demander laquelle (seul cas d'arrêt hors des trois).
- `git fetch origin`, puis une branche courte partie d'`origin/master` : `git switch -c feat/<slug> origin/master` en local, la branche imposée par la session dans un fil cloud. Dépôt superficiel (`unrelated histories` plus tard) : `git fetch --deepen=200 origin master`. Dans un worktree ou un conteneur neuf : `pnpm install --frozen-lockfile`.
- Board : passer le `work` du ticket à `en-cours` avec le lien du fil (§ Board de la roadmap).
- Lire le code de la zone touchée, la feature existante la plus proche, et les sections Contraintes et Impasses de `docs/technical-debt.md` si la feature touche la coquille de démarrage, le prérendu ou la home.

## Étape 2. ARRÊT 1 : éclaircir le besoin (si nécessaire)

Écrire le compte rendu fonctionnel (format ci-dessous), puis décider :

- **Le ticket et le code suffisent** à trancher chaque comportement et chaque cas à la marge : publier le compte rendu pour information, dire qu'il sert de contrat, et enchaîner sans attendre. L'utilisateur peut encore corriger à l'arrêt 2 ou 3.
- **Il reste des inconnues** (entrée `?`, « périmètre à cadrer », plusieurs lectures possibles, choix produit, interaction avec une autre feature) : mini brainstorm avec `product-management:product-brainstorming` pour explorer le problème et les options, puis un seul message qui contient le compte rendu et les questions, chacune avec sa recommandation. Une à trois questions, en fin de message, recommandation d'abord. **ARRÊT.**

**Découper avant de construire.** Une entrée `L` ou `XL` se découpe en tranches qui ont chacune un sens pour l'utilisateur et partent seules en production, la plus petite utile d'abord : le découpage proposé fait partie des questions. La première tranche devient le périmètre de ce flow ; les suivantes restent dans la roadmap, l'entrée passe en 🚧 En cours quand la première est livrée.

**Compte rendu fonctionnel.** Il sert de contrat : les tests en sortent et la maquette le met en image. Guides d'écriture de `product-management:write-spec`, sans rejouer son questionnaire, réduits à :

1. **Ce que fait la feature**, du point de vue de l'utilisateur, rôle par rôle quand ils diffèrent (hôte et participant, connecté et visiteur sans compte).
2. **Cas à la marge**, un par ligne avec le comportement attendu. Passer toute la liste : état vide, valeurs limites et doublons, droits (qui peut, ce que voit celui qui ne peut pas), soirée clôturée ou expirée, action concurrente, échec réseau ou d'un service externe, mobile, FR et EN, données créées avant la feature, et pour toute route anonyme ou tout lien public : ce qu'il expose et ce qui protège un quota externe.
3. **Hors périmètre**, une ligne chacun.
4. **Critères d'acceptation** en Given / When / Then, un par comportement, testables seuls : c'est la liste des tests.

Rester sur le comportement, jamais sur l'implémentation. Le compte rendu vit dans la conversation (et en mémoire du projet pour les décisions), pas dans le dépôt : les tests en sont la trace versionnée.

## Étape 3. ARRÊT 2 : maquette (si l'écran change)

**Sauter** si la feature ne touche pas au front, si le changement est petit et localisé (un libellé, un champ dans un formulaire existant, un bouton dans un composant en place), ou si l'utilisateur a déjà fourni le rendu attendu. Le dire en une ligne et passer à l'étape 4.

Sinon (nouvel écran, refonte, composant structurant, changement de hiérarchie visuelle) :

- Charger `artifact-design`, et `frontend-design:frontend-design` pour la direction visuelle d'un nouvel écran. Publier une page HTML autonome en Artifact (canvas sombre, accent bleu), bâtie sur les jetons de `apps/web/src/styles/01-foundation.css` et les composants de `apps/web/src/shared/components/` : partir de l'existant, jamais d'un wireframe générique. Garder la source dans le dossier partagé du projet (`/mnt/project-files/<slug>/maquette.html`) quand il existe.
- Proposer **deux ou trois pistes (A, B, C)** quand un choix est ouvert, avec une recommandation, plutôt que d'imposer une option.
- Chaque écran en PC et en mobile (navigation, barre du bas et feuilles `Sheet` changent, ce n'est pas une réduction), et les états qui comptent : vide, chargé, hôte et participant, cas à la marge du compte rendu.
- Libellés définitifs passés par `design:ux-copy`, en FR, courts et factuels : pas d'intro de remplissage sous un titre, rien qui sonne IA, pas d'explication dans un état vide quand le titre et le bouton suffisent.
- Avant de la montrer : `design:design-critique`, `design:accessibility-review` pour un nouvel écran, `design:design-system` si un nouveau composant partagé apparaît. Corriger ce qui en sort.

Terminer par le lien de la maquette, les points à trancher et la recommandation. **ARRÊT.** Itérer jusqu'au choix ; « pars sur la solution choisie » veut dire coder.

## Étape 4. Dev en TDD

1. **Plan de tests** avec `engineering:testing-strategy` : chaque critère d'acceptation, sa couche (domaine ou use case dans `MoviePicker.Api.Tests`, endpoint dans `MoviePicker.Api.IntegrationTests`, hook ou composant en `*.test.ts(x)` à côté du fichier, Playwright dans `e2e/` seulement pour un parcours multi-pages). Le niveau le plus bas capable d'observer le cas. Le plan reste interne, pas de message.
2. **Rouge, vert, refacto, un critère à la fois.** Le test échoue d'abord pour la bonne raison (une assertion, pas une erreur d'import), puis le minimum qui le fait passer, puis le nettoyage. Un bug rencontré en route : le test reproduit d'abord le symptôme. Cause pas évidente : `engineering:debug`.
3. **Ordre des couches** : API (domaine, use case, endpoint), puis `pnpm run openapi:export && pnpm run openapi:types`, puis front. Front seul : logique pure ou hook d'abord, composant ensuite. Un choix d'architecture qui engage (nouvel adaptateur, nouvelle entité, nouveau service externe) se pose avec `engineering:architecture`.
4. **Lancers ciblés uniquement** : `pnpm --filter web exec vitest run <chemin>`, `dotnet test <projet> --filter "FullyQualifiedName~<Classe>"`, `pnpm --filter web exec tsc --noEmit`, `pnpm exec eslint <fichiers>`. Ni suite complète, ni `verify:local`. Après un échec, ne relancer que ce qui a échoué.
5. **Règles du dépôt les plus coûteuses à rattraper** : primitives de `shared/components/` avant tout CSS ou composant local, éditer l'existant plutôt que créer, aucun commentaire, chaque libellé dans `fr.ts` et `en.ts`.

## Étape 5. Vérifier soi-même

Lancer web et API (`/verify`, ou sa section Conteneur cloud), se connecter avec `dev@test.local`, et contrôler, sur PC puis sur mobile :

1. **Rien d'oublié** : jouer chaque critère d'acceptation, cas à la marge compris.
2. **Conforme à la maquette** : écrans, états, libellés, positions.
3. **Pas d'affichage bizarre** : texte coupé ou débordant, centrage vertical, espace vide, défilement horizontal, survol collé sur mobile, thème sombre, console sans erreur.
4. **Composants de l'app** : chaque bouton, pastille, champ, modale, menu ou état de page passe par une primitive de `apps/web/src/shared/components/` ou un composant existant de la feature.
5. **iPhone** : en local, rejouer chaque écran mobile touché dans WebKit avec Playwright (AGENTS.md § Compatibilité iPhone et iPad) ; dans le cloud, WebKit n'est pas installé : viewport iPhone dans Chromium et passage de la liste de pièges d'AGENTS.md sur le diff, en le disant à l'arrêt 3.

Corriger ce qui sort (par un test quand c'est du comportement).

## Étape 6. Revue de code et préparation de la livraison

Systématique, sur tout le diff depuis `origin/master`, avant de rendre la main. Contexte chargé ou grosse feature : les revues partent en sous-agents (§ Contexte chargé ou grosse feature).

1. `engineering:code-review` (correctness, sécurité, performance, cas oubliés). **Corriger tous les retours** : un bug passe par un test qui le reproduit d'abord. Un retour jugé faux se note avec sa raison dans le message de l'arrêt 3. Un retour qui demande un choix produit devient une question de l'arrêt 3, avec recommandation.
2. `/security-review` en plus dès que la feature touche l'authentification, les droits, un nouvel endpoint, une route anonyme, un lien public, une entrée utilisateur ou un service externe appelé à la demande (quota, cache des échecs).
3. `/simplify` sur le diff corrigé (réutilisation, simplification, duplication).
4. Portes locales que la CI jouerait plus tard : `pnpm run lint` (règles SonarJS comprises), build API `-warnaserror` des projets touchés, `pnpm run test:changed`, tests ciblés de ce que la revue a modifié. Passer les pièges Sonar connus (fin de fichier) sur le diff.
5. Préparer, sans encore fusionner :
   - Roadmap : rien à écrire dans le dépôt, ni `docs/roadmap.md` ni la frise de `/tech`, qui se régénèrent à l'étape 8. Une tranche note pour l'étape 8 ce qui reste du ticket (titre, description, taille).
   - `CHANGELOG.md`, sous `## [Non publié]` : `Added` pour une nouveauté (version mineure), `Changed`, `Fixed`, `Security` sinon (correctif). Format des lignes voisines, `- **Ce que l'utilisateur obtient** : précision.`, côté utilisateur, sans détail technique : la ligne s'affiche telle quelle dans `/nouveautes`.
   - Une dette repérée en route va dans `docs/technical-debt.md` (prochain numéro `DEBT-xxx` libre sur `origin/master`). Dans un fil de projet, prévenir le coordinateur, qui ouvre un fil dédié pour la traiter.
6. Commit sur la branche (`feat(<scope>): …`, Conventional Commits en anglais) et push de la branche de travail.

## Étape 7. ARRÊT 3 : test par l'utilisateur

Un message court :

- en local : les URLs, serveurs laissés allumés ;
- dans le cloud : captures PC et mobile (sombre et clair si le thème compte) dans `/mnt/project-files/<slug>/`, jointes au message, et une courte vidéo Playwright (`recordVideo`) quand le parcours a plusieurs étapes ;
- ce qu'il y a à regarder (le parcours, les cas à la marge qui se voient), ce que la vérification n'a pas pu couvrir (WebKit dans le cloud, service externe sans clé), les retours de revue écartés ou qui demandent un choix ;
- la version qui partira (mineure ou correctif) et la file de livraison si un autre fil livre en ce moment ;
- en dernière ligne : « Réponds go prod quand c'est bon. »

**ARRÊT.** Un problème signalé : test qui le reproduit, correction, contrôles de l'étape 5 sur ce qui a bougé, puis `engineering:code-review` sur ce nouveau delta et correction de ses retours, nouvelles captures ou serveurs relancés, nouvel **ARRÊT**. Un `dotnet test` pendant que l'API de dev tourne meurt sur le verrou du binaire (MSB3027) : arrêter l'API avant, la relancer après.

## Étape 8. Livraison sur master (automatique)

Dès le go, sans autre question. Arrêter d'abord les serveurs de dev et fermer l'onglet du navigateur : ils saturent le CPU et le binaire verrouillé fait échouer le build API.

**File de livraison.** `deploy.yml` ne met en ligne que la tête de `master` : une seule livraison à la fois entre le push et la production. La voie est libre quand la version d'`origin/master` (`APP_VERSION` dans `apps/web/src/shared/appVersion.ts`) a déjà son tag `vX.Y.Z` sur `origin` et qu'aucun run `deploy.yml` n'est en cours. Un commit de release sans tag, c'est un autre fil entre push et production : attendre son tag (rappel toutes les 15 à 30 minutes, sans boucle) en gardant sa branche prête, et le dire à l'utilisateur une fois. Plus de trois heures sans mouvement de ce côté : lui signaler que la file est bloquée et par quelle version. Tant qu'une livraison est en vol, aucun autre fil ne pousse sur `master`, même un commit de doc : chaque push déplace la tête que `deploy.yml` mettra en ligne et oblige à attendre une nouvelle CI verte.

Voie libre, dans cet ordre :

1. `git fetch origin`, branche d'intégration `git switch -c integrate/<slug> origin/master`, `git merge --no-ff <branche de la feature>`. Conflit sur `CHANGELOG.md` : garder les deux côtés. Conflit sur `docs/roadmap.md` ou `generated/roadmapNext.ts` : prendre n'importe quel côté, le point 3 les régénère.
2. Si des fichiers de code ont changé depuis la revue (conflit résolu, correctif de l'arrêt 3 pas encore revu) : `engineering:code-review` sur ce delta et correction avant d'aller plus loin.
3. Board : le ticket passe en Livré (`col: "livre"`, `work` à `master`), ou, pour une tranche, en `encours` réécrit sur ce qui reste ; puis la photo de la roadmap (§ Board de la roadmap). `pnpm run release` : il lit `## [Non publié]`, annonce la version et réécrit `CHANGELOG.md` et `APP_VERSION`. Commit `chore(release): X.Y.Z`, photo comprise. `--major` seulement sur décision de l'utilisateur.
4. `git push origin HEAD:master`, hooks compris (jamais `--no-verify`). Push refusé parce que `master` a bougé : revérifier la file, refaire une branche d'intégration et `release` depuis la nouvelle tête. Jamais deux commits de release empilés.
5. Board : `work` à `master` si ce n'est pas déjà fait.
6. Suivre le run `ci-cd.yml` du SHA poussé jusqu'au bout (une trentaine de minutes). Rouge : le corriger avant toute autre chose, par un nouveau commit qui repasse par cette étape (test d'abord, revue du delta), la voie restant tenue par ce fil. Ne jamais annoncer « vert » sans run vert.

## Étape 9. Mise en production (automatique)

Une livraison, une version, le jour même, recette d'abord.

1. Noter la release que la prod sert (dernier tag `v*`, ou `/health/ready` en local) : c'est la cible d'un retour arrière.
2. Si la feature apporte une migration (`IDataMigration` idempotente et compatible avec la version d'avant), un secret ou un changement d'infra : `engineering:deploy-checklist`.
3. Recette : `gh workflow run deploy.yml --ref master -f stage=staging -f target=all` (cloud : `gh api -X POST repos/Affy657/Movie-Picker/actions/workflows/deploy.yml/dispatches -f ref=master -f 'inputs[stage]=staging' -f 'inputs[target]=all'`). Suivre jusqu'au bout, `deploy-guard` vert. Lighthouse qui échoue sur un Chrome qui ne démarre pas : relancer les jobs en échec (`rerun-failed-jobs`). En local, vérifier que la recette sert le SHA et rejouer le parcours une fois.
4. Production : même commande avec `stage=production`. Le job `publish-release` doit créer le tag `vX.Y.Z` et sa release GitHub : c'est aussi ce tag qui libère la file de livraison des autres fils.
5. Si le connecteur Sentry est là : aucune issue nouvelle sur cette release dans les minutes qui suivent. Une régression : retour arrière vers la release du point 1 (`rollback.yml`, `rollback-front.yml`, commandes dans AGENTS.md), puis le dire.

## Étape 10. Clôture

- Board : `work` à `livre` avec la version.
- Si Prochainement passe sous trois entrées : proposer à l'utilisateur la suivante à y monter, sans la monter seul.
- Mémoire du projet : la version en prod, son SHA, les décisions qui serviront aux tranches suivantes, les pièges nouveaux (et, s'ils sont durables, les ajouter à ce skill ou à AGENTS.md plutôt qu'en mémoire).
- Message final, court : la version en ligne, le lien de sa release GitHub, ce qui reste éventuellement (tranches suivantes).

## Board de la roadmap

La roadmap vit dans la base de données de l'artefact du board (slug `Tva1BX99FrYcMDtjdzkkjd`), seule source : l'utilisateur y déplace les tickets sans commit. `docs/roadmap.md` et `apps/web/src/app/pages/tech/generated/roadmapNext.ts` n'en sont qu'une photo, régénérée à chaque livraison.

- Un ticket est le document `tickets/<id>` : `title`, `desc`, `size` (`S`, `M`, `L`, `XL`, `?`), `theme`, `col` (`encours`, `prochainement`, `backlog`, `pause`, `rejetee`, `livre`), `rank` (ordre croissant dans sa colonne), `shortFr` et `shortEn` (libellé de la frise `/tech`, trois à cinq mots, obligatoire en Prochainement), `work` (état du fil). `meta/board` porte `themes` et `changedAt`.
- Lire : `db_query` sur `tickets`, `col` égal à `prochainement`, trié par `rank` ; « ticket N » est le N-ième.
- `work` : `db_get` puis `db_write` `update` avec `ifVersion`, champ `work` seul : `{state, at, thread, threadTitle}`, `state` parmi `en-cours`, `pr` (avec `pr` et `prNumber`), `master`, `livre` (avec `version`).
- Toute autre écriture sur un ticket (colonne, rang, texte, libellés) pose aussi `changedAt` de `meta/board` à l'heure courante, dans le même `db_write`.
- Photo, juste avant `pnpm run release` : `db_get` de `meta/board`, `db_query` des tickets dont `col` est dans `encours`, `prochainement`, `backlog`, `pause`, `rejetee` (limit 200). Si `changedAt` est celui que cite la note en tête de `docs/roadmap.md`, rien à faire. Sinon, recopier ces documents dans un fichier hors du dépôt, la meta en première ligne puis un ticket par ligne tels que la base les rend, et lancer `pnpm run roadmap:snapshot -- <fichier>`. Un ticket de Prochainement sans libellé court fait échouer le script : écrire `shortFr` et `shortEn` sur le ticket, puis relancer.
- Sans accès à la base (session locale sans `ArtifactData`) : ne rien écrire et le dire dans le message final ; la livraison suivante rattrape la photo.

## Quel skill, quand

| Moment | Skill |
|---|---|
| Ticket flou, entrée `?` | `product-management:product-brainstorming` |
| Compte rendu fonctionnel | `product-management:write-spec` (guides seulement) |
| Maquette | `artifact-design`, `frontend-design:frontend-design`, `design:ux-copy`, `design:design-critique`, `design:accessibility-review`, `design:design-system` ; `dataviz` pour un graphique |
| Plan de tests | `engineering:testing-strategy` |
| Choix d'architecture | `engineering:architecture` |
| Bug sans cause évidente | `engineering:debug` |
| Lancer et piloter l'app | `/verify` |
| Revue avant le test et avant la fusion | `engineering:code-review`, `/security-review`, `/simplify` (en sous-agents si le contexte est chargé) |
| Migration, secret, infra | `engineering:deploy-checklist` |

## Pièges connus

- **Sonar** (le job `sonar` de master échoue même avec un Quality Gate vert) : complexité cognitive S3776 (sortir des fonctions, comme `EnsureAllowedByTheHost` dans `AddMovieHandler`) ; une prop qui reçoit une fonction renvoyant du JSX commence par `render` (S6478) ; `role="status"` ou `role="group"` écrits à la main : utiliser `<output>` ou `<fieldset>` ; `replaceAll` plutôt qu'une regex globale sur une chaîne littérale (S7781) ; trois tests de même forme (préparer, défiler ou cliquer, une assertion) deviennent un `it.each` (S5976, invisible au poste) ; aucune duplication.
- **Ponctuation française** : dans `fr.ts`, l'espace avant `? ! : ;` et à l'intérieur de `« »` est une insécable U+00A0 (`localeParity.test.ts` refuse le reste). Dans un nom accessible attendu (`getByRole(..., { name })`), écrire `\u00a0` ; `getByText`, `toHaveTextContent` et Playwright normalisent les blancs.
- **Stub Lighthouse** : tout nouveau champ requis d'une réponse servie par `scripts/lighthouse-stub.mjs` doit y être ajouté, sinon `test:scripts` casse le pre-push.
- **xUnit1044** au pre-push de la release : une `TheoryData` ne porte que des types sérialisables.
- **Faux TMDB** : plusieurs tests d'intégration (`MovieDetailsEndpointTests` et voisins) ont leur propre faux qui implémente `ITmdbMovieSearch`, à compléter à chaque méthode ajoutée à l'interface.
- **E2E passkey** impossible tant que l'E2E tourne sur `127.0.0.1` (le RP ID WebAuthn est `localhost`).
