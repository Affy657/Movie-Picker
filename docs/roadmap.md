# Roadmap de Movie Picker

> Ce fichier est une photo du board de la roadmap, régénérée par `pnpm run roadmap:snapshot` dans le commit de version de chaque livraison : il ne se modifie pas à la main. Dernière photo : board modifié le 2026-12-21T15:45:00.000Z.

Le backlog du projet, en flux continu : ce qui est en cours, ce qui vient ensuite dans l'ordre, le reste gardé dans un coin, rangé par thème, et les idées écartées. Ce qui est livré n'y figure plus : l'historique vit dans [`CHANGELOG.md`](../CHANGELOG.md) et dans le journal des versions de l'application (`/nouveautes`).

---

## Principes

- **Flux continu** : aucune version planifiée, aucun lot. Chaque entrée se livre seule, sur une branche courte fusionnée dans `master` et mise en production le jour où elle est prête, avec sa propre version calculée à partir du CHANGELOG (voir `AGENTS.md`). Une entrée livrée sort de ce fichier.
- **Statuts** : la section porte le statut de ses entrées.
  - 🚧 **En cours** : une partie est déjà en ligne et la suite est engagée, typiquement les tranches restantes d'une entrée découpée. Deux entrées au plus : on finit avant d'ouvrir.
  - ⏭️ **Prochainement** : les entrées à prendre ensuite, numérotées dans l'ordre où elles se prennent. Pas de plafond : la liste reste triée, et la première entrée est toujours la prochaine prise.
  - 💡 **Backlog** : tout le reste, rangé par thème, l'entrée la plus utile en tête de chaque thème. Ni date ni promesse.
  - ⏸️ **En pause** : commencée ou décidée, puis suspendue volontairement. L'entrée dit pourquoi et ce qui la relancerait.
  - 🗄️ **Rejetée** : une idée qui ne semble plus pertinente au vu de ce que l'application est devenue, mise de côté plutôt que supprimée. L'entrée garde sa description et dit en fin de ligne pourquoi elle a été écartée ; elle ne revient que sur décision explicite.
- **Ce qui fixe l'ordre** : l'usage mesuré passe avant l'envie. Ce qui fait entrer du monde dans une soirée passe avant une nouvelle surface, et une surface qu'on ne sait pas mesurer se mesure avant d'être enrichie. Une entrée du backlog monte en Prochainement quand un besoin réel la porte : un retour d'utilisateur, une issue `user-feedback`, une mesure.
- **Tailles t-shirt** : chaque entrée porte une estimation de charge, indépendante de sa valeur produit. Échelle calibrée sur l'empreinte réelle des features déjà livrées.
  - `S` : moins de 800 lignes, une seule couche (front ou API), pas de changement de modèle.
  - `M` : 800 à 2000 lignes, front et API, au plus un champ ajouté au modèle.
  - `L` : 2000 à 5000 lignes, nouvelle entité ou nouveaux endpoints, plusieurs écrans touchés.
  - `XL` : au-delà, chantier structurant.
  - `?` : périmètre pas assez défini pour être estimé.
- **Découper avant de construire** : une entrée `L` ou `XL` se découpe en tranches livrables seules avant d'être commencée. La première tranche part, les suivantes restent ici sous forme d'entrées plus petites.
- **Dette technique** : ce qui existe et fonctionne moins bien qu'il ne devrait vit dans [`technical-debt.md`](technical-debt.md), jamais ici.
- **Format d'une entrée** : une ligne, ``- `taille` **Titre** : description`` (numérotée en Prochainement), ni version ni date après le titre. La description tient en une à deux phrases et 300 caractères au plus, et dit ce que l'utilisateur obtient plutôt que comment c'est construit. Une dépendance se dit en fin de description.

---

## 🚧 En cours

Aucune entrée : la suivante est la première de Prochainement.

---

## ⏭️ Prochainement

1. `M` **Indicateurs DORA sur /tech** : fréquence de mise en production, délai entre un commit et la production, taux d'échec des déploiements et temps de retour arrière, calculés à chaque build depuis l'historique GitHub et affichés sur /tech comme les autres chiffres.
2. `?` **Revoir la gestion du cache** : revoir tout le cache, du navigateur à l'API (service worker, requêtes du front, en-têtes HTTP et ETag, réponses TMDB, CDN), mesurer ce qui en sort, puis le pousser plus loin pour des pages plus rapides et moins d'appels.
3. `?` **Accompagner les premiers pas** : après l'inscription, un nouveau venu est guidé jusqu'à sa première vraie soirée : un e-mail de bienvenue, une soirée d'essai pour découvrir proposer, voter et tirer au sort, des repères discrets aux premières visites et une liste de premiers pas sur l'accueil. Prolonge /bienvenue.
4. `?` **Serveur MCP : la suite** : ce qui est resté hors du premier serveur MCP : la publication dans l'annuaire des connecteurs de Claude, des mini-interfaces dans la conversation (MCP Apps, par exemple le vote avec ses affiches), d'autres assistants que Claude (ChatGPT…) et les actions d'hôte. Dépend du serveur MCP.
5. `S` **Chiffres du README générés** : le bandeau du README (tests, versions, couverture) est écrit au build depuis les mêmes chiffres que /tech, et une porte refuse un écart : un recruteur ne lit plus deux nombres différents.
6. `S` **Décisions d'architecture écrites (ADR)** : une dizaine de décisions d'architecture au format contexte, décision, alternatives écartées, conséquences, dans docs/adr et liées depuis /tech et le README.
7. `M` **OpenTelemetry, SLO et budget d'erreur** : traces, métriques métier et journaux corrélés par OpenTelemetry vers Cloud Trace et Cloud Monitoring, SLO de disponibilité et de latence en Terraform, alertes par consommation du budget, budget restant affiché sur /statut.
8. `M` **Temps réel par change streams MongoDB** : une soirée se met à jour dès qu'un ami agit, sans relire la base chaque seconde : un change stream par instance remplace le sondage, et une session révoquée tombe aussitôt sur toutes les instances. Dépend du palier du cluster Atlas.
9. `S` **Environnement local par Aspire** : un AppHost Aspire lance d'une commande MongoDB, l'API et le front, avec le tableau de bord des traces en local. Après OpenTelemetry.
10. `M` **Outbox transactionnelle des notifications** : une notification ne se perd plus quand l'envoi échoue après l'écriture : l'intention s'écrit dans la même transaction et un travailleur l'envoie au moins une fois, dédupliquée. Rouvre E4 du registre pour la vitrine.
11. `S` **Tests de propriétés et score de mutation** : tests de propriétés sur les règles du domaine (tirage pondéré, récurrence, horaires, score Pop-corn) et passe Stryker hebdomadaire sur le domaine, avec un seuil et le score affiché sur /tech.
12. `M` **CSP stricte, CodeQL et scan dynamique** : Content-Security-Policy par empreintes sur le site avec rapports dans Sentry, CodeQL sur C# et TypeScript, scan OWASP ZAP de la recette chaque semaine.
13. `L` **API découpée en projets par couche** : Domain, Application, Infrastructure et Api deviennent des projets distincts : le compilateur refuse une dépendance interdite. À faire en dernier, seul sur l'API, sans déplacer AesGcmXmlDecryptor d'assembly.
14. `M` **Back-office d'administration** : une console réservée à l'administrateur et protégée par passkey : indicateurs d'usage, modération des comptes et des contenus signalés, notifications en échec à relancer, et un journal d'audit de chaque action. Après l'outbox des notifications et OpenTelemetry.

---

## 💡 Backlog

### La soirée, du vote à la note

- `L` **Plateformes de streaming par compte** : chacun renseigne dans son profil ses abonnements, et une soirée marque disponible un film présent sur la plateforme d'au moins un participant. Un panneau de la soirée liste les plateformes retenues, à cocher ou décocher à la main.
- `M` **Notes à l'aveugle, révélées ensemble** : les notes d'un film restent cachées jusqu'à ce que tous les participants aient noté, ou 48 h après la soirée. Une notification annonce alors leur révélation, avec la moyenne, le plus grand écart, qui a adoré et qui a détesté.
- `M` **Un agenda des soirées à suivre** : un lien à coller une fois dans Google Agenda ou le Calendrier d'Apple, où chaque soirée rejointe et chaque soirée de ses groupes apparaît d'elle-même et suit ses changements de date.
- `M` **Soirée à distance synchronisée** : une fois le film gagnant désigné, la page soirée guide l'hôte pour lancer une session de visionnage synchronisé avec une extension existante (Teleparty, Scener…) et en partage le lien aux participants.
- `M` **Rappels de soirée par e-mail** : le rappel d'une soirée (la veille, une heure avant) arrive aussi par e-mail, à activer dans Paramètres, Notifications. Utile sur un iPhone où l'app n'est pas installée et ne reçoit donc aucun push.
- `M` **Réglages par défaut de mes soirées** : l'hôte choisit dans ses paramètres le modèle de soirée appliqué d'office à chaque nouvelle soirée, et y gère ses modèles enregistrés (renommer, supprimer).

### Accueil, aide et contact

- `?` **Événements hebdomadaires** : un rendez-vous qui change chaque semaine sur l'accueil, sous une forme à définir : thème à respecter par le film gagnant d'une soirée, événement saisonnier comme Halloween ou Noël.

### Bibliothèque de films

- `XL` **Espace communautaire des listes** : un espace où l'on parcourt les listes publiées par les membres, à la manière de Letterboxd : aimer, suivre, cloner une liste, chercher par popularité, thème ou auteur. Davantage de listes éditoriales créées par défaut pour le remplir dès l'ouverture.
- `L` **Listes intelligentes** : une liste qui se remplit toute seule dans tout le catalogue TMDB à partir de règles combinées (genres, décennie, note, durée, acteurs, réalisateur, plateformes) et se met à jour d'elle-même, à enregistrer dans Mes listes comme une saga.

### Fiches films

- `XL` **Vrai support des séries (progression par épisode)** : suivre la saison et l'épisode en cours d'une série et le prochain à voir, via les endpoints TMDB dédiés. Remplace le traitement actuel d'une série comme un simple film.

### Profil et social

- `M` **Compatibilité ciné** : score de compatibilité avec un ami, calculé sur les films « déjà vu » et les notes en commun.
- `L` **Fil d'actualité** : un fil qui rassemble l'activité des comptes suivis (soirées créées et terminées, films notés, listes publiées) et les soirées publiques à venir. Il prolonge la rangée « Vos amis ont vu » de l'accueil, limitée aux films vus.
- `L` **Sondage de soirée dans un groupe** : sur la page d'un groupe, un membre propose plusieurs idées de soirée (thème, lieu, description, horaire) et les membres votent pour celles qui leur plaisent. L'idée retenue devient une soirée du groupe, déjà réglée. Prolonge le sondage de disponibilité.
- `L` **Chat de groupe** : discussion en temps réel entre les membres d'un groupe, sur la page du groupe (panneau latéral sur ordinateur, onglet sur mobile), pour parler des films vus et organiser la prochaine soirée sans passer par une autre messagerie.
- `XL` **Messages privés** : messagerie directe entre deux utilisateurs qui se suivent mutuellement, accessible depuis le profil public ou la liste de follows, pour organiser une soirée en dehors d'une soirée existante.

### Plateforme

- `XL` **Application mobile native** : une vraie application iOS et Android, pleinement intégrée à la plateforme, avec les notifications du système et tout le parcours hors navigateur. Le prototype de cours archivé dans `archive/mobile` n'est pas à reprendre.
- `M` **Story Instagram en un geste** : depuis l'application mobile, un bouton pose l'image du recap directement dans une story Instagram, avec un lien cliquable qui ramène au recap. Dépend de l'application mobile native.

---

## ⏸️ En pause

- `XL` **Refonte visuelle de la plateforme** : Movie Picker prend l'allure d'une salle de cinéma, fond noir, film à la une en grand, affiches vivantes au survol, rangées jusqu'au bord. En pause pour essayer d'autres approches ; reprise par étages (jetons, composants, mises en page) quand l'une est retenue.

---

## 🗄️ Rejetée

- `S` **Description de soirée** : champ libre en complément du titre, à la création comme ensuite par l'hôte, affiché en tête de la page soirée pour dire à l'invité dans quoi il entre (thème, consignes, lieu). Écartée : la fenêtre de création garde le moins de champs possible, et le titre et le thème disent déjà à l'invité dans quoi il entre.
- `XL` **Mode Battle / Tournoi** : alternative à la roue, l'hôte lance un tournoi en duels ; deux films s'affrontent, les participants votent, et le gagnant passe au tour suivant jusqu'au champion. Écartée : les votes, la roue et le choix de l'hôte suffisent à trancher.
- `L` **Soirée de démo sans compte** : un bouton de l'accueil ouvre une soirée déjà remplie de participants fictifs, de films proposés et de votes, où le visiteur vote et lance la roue sans créer de compte. Écartée : la page « Comment ça marche » a déjà une roue jouable sans compte.
- `S` **Serveur Discord Movie Picker** : un serveur communautaire pour les retours, les idées et l'annonce des versions, avec un lien d'invitation dans le pied de page et la page « Comment ça marche », sans remplacer les tickets GitHub. Écartée : « Envoyer un retour » et les tickets GitHub suffisent à recueillir les retours.
- `M` **i18n étendue** : langues supplémentaires au-delà de FR / EN ; variantes régionales, RTL si besoin. Écartée : le français et l'anglais couvrent le public de l'application.
- `M` **Connexion Discord, Meta et Twitch** : trois fournisseurs OAuth supplémentaires aux côtés de Google et GitHub, dans la section « Connexions » existante. Écartée : l'e-mail, Google et GitHub couvrent déjà l'inscription.
- `L` **Badges / achievements** : quatre badges (Organisateur, Cinéphile, Faiseur de rois, Juré assidu), dont le code de calcul a été supprimé ; à concevoir avec un design abouti et réimplémenter.
