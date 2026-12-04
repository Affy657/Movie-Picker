# Roadmap de Movie Picker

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

- `L` **Thème imposé par l'hôte** : l'hôte impose déjà jusqu'à trois genres, une période et un acteur ou un réalisateur, les films hors thème sont refusés ou sortent du tirage. Reste à imposer un âge maximal qui remplacera « Masquer les films 18+ ».

---

## ⏭️ Prochainement

1. `M` **Bilan de l'année** : après le bilan de chaque groupe, chaque membre reçoit aussi le sien, à partager en story, et une notification annonce les bilans début décembre.
2. `M` **Refaire les visuels du bilan de l'année** : les cartes du bilan sont redessinées, et chaque membre a bien un bilan personnel en plus du bilan de chacun de ses groupes. Se fait avec l'entrée Bilan de l'année.
3. `?` **Améliorer la page d'un groupe** : la page d'un groupe gagne en clarté et en utilité pour ses membres. Périmètre à cadrer.
4. `?` **Revoir toute la page Paramètres** : la page Paramètres est reprise dans son ensemble, de sa navigation à chacune de ses sections. Périmètre à cadrer.
5. `M` **Avatars de personnages de films** : comme sur Netflix, le choix d'avatar propose des portraits de personnages de cinéma, rangés par univers, à la place des robots et des emoji. La photo personnelle reste. Les images doivent être libres d'usage (illustrations maison plutôt que captures de films), point à trancher au cadrage.
6. `M` **Mini-jeu de fin de soirée** : un petit jeu à une touche, dans l'esprit du dinosaure de Chrome hors connexion, pour patienter pendant que le groupe débat du film. Il se lance depuis la soirée une fois le film tiré et garde le meilleur score de chacun.

---

## 💡 Backlog

### La soirée, du vote à la note

- `L` **Rejoindre une soirée sans compte** : un invité entre dans une soirée avec un simple prénom, propose des films et vote sans s'inscrire. Le compte lui est proposé après le recap, pour garder ses notes et retrouver la soirée.
- `L` **Plateformes de streaming par compte** : chacun renseigne dans son profil ses abonnements, et une soirée marque disponible un film présent sur la plateforme d'au moins un participant. Un panneau de la soirée liste les plateformes retenues, à cocher ou décocher à la main.
- `M` **Notes à l'aveugle, révélées ensemble** : les notes d'un film restent cachées jusqu'à ce que tous les participants aient noté, ou 48 h après la soirée. Une notification annonce alors leur révélation, avec la moyenne, le plus grand écart, qui a adoré et qui a détesté.
- `M` **Un agenda des soirées à suivre** : un lien à coller une fois dans Google Agenda ou le Calendrier d'Apple, où chaque soirée rejointe et chaque soirée de ses groupes apparaît d'elle-même et suit ses changements de date.
- `M` **Soirée à distance synchronisée** : une fois le film gagnant désigné, la page soirée guide l'hôte pour lancer une session de visionnage synchronisé avec une extension existante (Teleparty, Scener…) et en partage le lien aux participants.

### Accueil, aide et contact

- `?` **Événements hebdomadaires** : un rendez-vous qui change chaque semaine sur l'accueil, sous une forme à définir : thème à respecter par le film gagnant d'une soirée, événement saisonnier comme Halloween ou Noël.

### Bibliothèque de films

- `M` **Alerte d'arrivée en streaming** : quand un film de la liste « À voir ensemble » d'un groupe arrive sur une plateforme en France, ses membres sont prévenus, avec un bouton qui crée une soirée du groupe où le film est déjà proposé.
- `L` **Listes intelligentes** : une liste qui se remplit toute seule dans tout le catalogue TMDB à partir de règles combinées (genres, décennie, note, durée, acteurs, réalisateur, plateformes) et se met à jour d'elle-même, à enregistrer dans Mes listes comme une saga.
- `M` **Top 500 Letterboxd** : le classement officiel des 500 films les mieux notés sur Letterboxd, mis à jour chaque semaine, s'enregistre dans Mes listes. Un réglage de cette liste affiche sur les cartes de films un badge « #N » avec la place du film dans le top.

### Fiches films

- `M` **Ouvrir le film sur sa plateforme** : depuis la fiche d'un film, chaque plateforme qui le propose en France, en abonnement, location ou achat, ouvre directement la page du film chez elle, au lieu de la page de disponibilités de TMDB. Dépend de l'API Movie of the Night.
- `S` **Note Letterboxd sur la fiche d'un film** : la fiche d'un film affiche sa note moyenne Letterboxd et son nombre de notes à côté de la note TMDB, avec un lien vers sa page Letterboxd.
- `XL` **Vrai support des séries (progression par épisode)** : suivre la saison et l'épisode en cours d'une série et le prochain à voir, via les endpoints TMDB dédiés. Remplace le traitement actuel d'une série comme un simple film.

### Profil et social

- `M` **Une liste en vitrine sur le profil** : un membre épingle l'une de ses listes publiques en haut de son profil, avec ses affiches et son nombre de films, pour la montrer à ceux qui le visitent.
- `M` **Cadres d'avatar à débloquer** : un contour autour de l'avatar, gagné avec la flamme de soirées, le soutien Ko-fi ou un nombre de soirées, que le membre choisit d'afficher et que tous voient, sur son profil comme en soirée.
- `M` **Compatibilité ciné** : score de compatibilité avec un ami, calculé sur les films « déjà vu » et les notes en commun.
- `L` **Badges / achievements** : quatre badges (Organisateur, Cinéphile, Faiseur de rois, Juré assidu), dont le code de calcul a été supprimé ; à concevoir avec un design abouti et réimplémenter.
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
