# Audit du 2026-12-14 : accessibilité WCAG 2.1 AA

Question posée : Movie Picker est-il utilisable au clavier, au lecteur d'écran et au doigt, avec des contrastes suffisants, en thème clair comme en sombre, sur ordinateur comme sur iPhone ?

## Périmètre et méthode

- **Version auditée** : master `82f7cf2d` (1.69.0), seed de développement local, TMDB et Letterboxd simulés.
- **Pages** : 44 adresses, 16 en visiteur (accueil, Comment ça marche, connexion, inscription, mot de passe oublié, pages légales, soutenir, dossier technique, journal des versions, statut, fiche film, recherche, top 500 Letterboxd, 404, soirée, profil public) et 28 en compte connecté (accueil, création de soirée, mes soirées, listes, une liste, films vus, groupes, un groupe, sa liste commune, notifications, les huit rubriques des réglages, cinq soirées dans des états différents, fiche film, profil, bilan de l'année, parcours d'accueil).
- **Moteurs et formats** : Chromium 1280 x 900 et WebKit en iPhone 13, chacun en clair et en sombre, thème posé avant le chargement de la page et animations réduites pour que la mesure des couleurs ne tombe pas au milieu d'une transition.
- **Analyse automatique** : axe-core 4.14 (règles WCAG 2.0 et 2.1 A et AA, plus les bonnes pratiques), page entière, puis l'intérieur de chaque fenêtre et de chaque menu ouvert.
- **Clavier** : 60 tabulations par page depuis le chargement (ordre, élément ciblé visible, contour de focus présent, élément cliquable sans focus), puis 85 ouvertures de fenêtres et de menus au clavier sur 10 pages (focus à l'ouverture, nom, Échap, retour du focus, sortie par Tab).
- **Tactile** : taille de chaque cible sur iPhone 13 dans WebKit, au regard de la règle des 44 px d'`AGENTS.md`.
- **Reflux** : chaque page à 320 px de large.
- **Pas fait** : aucun lecteur d'écran réel (VoiceOver, NVDA), aucun zoom de texte à 200 % séparé du reflux à 320 px, le canvas du mini-jeu Pop-corn n'est vu qu'à travers ses contrôles. Ces points sont à confirmer sur un appareil.

État à la date de l'audit : les constats A01 à A09 sont corrigés dans le commit `e304214` de la branche `claude/project-thread-9l1wgo`, pas encore sur master. A10 attend un choix.

## Ce qui va bien

- **Aucune violation axe** sur les 44 pages, dans les deux thèmes et les deux moteurs, en dehors des constats ci-dessous et du bouton « Compte dev », qui n'existe qu'en développement.
- **Structure** : chaque page a un seul `<h1>`, un `<main>`, un titre de document propre, et le lien « Passer au contenu principal » est le premier arrêt de Tab.
- **Focus visible** : sur les quelque 2 600 arrêts de Tab relevés, aucun élément visible ne prend le focus sans contour.
- **Aucun élément cliquable hors du clavier** (bloc à `cursor: pointer` sans rôle ni `tabindex`).
- **Fenêtres** : toutes passent par `<dialog>` modal, portent un nom, reçoivent le focus, se ferment à Échap et rendent le focus au bouton qui les a ouvertes. Tab ne sort que vers l'interface du navigateur, ce que prévoit `<dialog>`.
- **Reflux** : aucune page ne défile de côté à 320 px.
- **Contrastes des rôles de couleur** : déjà gardés par `foundationContrast.test.ts` pour les huit accents ; l'audit n'a trouvé qu'un écart, créé par une opacité posée sur du texte (A05).
- **Formulaires** : `Field` relie libellé, aide et erreur, et l'erreur est annoncée (`role="alert"`).

## Priorité haute : menus inutilisables au clavier

### A01 Le menu d'actions d'un film ne prend pas le focus quand l'appareil demande moins d'animations

- **Critère** : 2.1.1 Clavier, 2.4.3 Parcours du focus. **Gravité** : majeure.
- **Constat** : dans une soirée, ouvrir « Plus d'actions pour … » au clavier laisse le focus sur le bouton. Le menu est rendu dans un portail en fin de page : Tab ne l'atteint pas et les flèches ne font rien. Retirer un film, l'exclure du tirage ou ouvrir sa fiche devient impossible au clavier. Le défaut n'apparaît qu'avec « Réduire les animations » activé, réglage courant chez les personnes qui naviguent au clavier ou à la synthèse vocale.
- **Cause** : la remise à zéro de `prefers-reduced-motion` dans `01-foundation.css` donnait à tout élément une transition de 0,01 ms, et `transition-property` vaut `all` par défaut. `visibility`, propriété héritée, transitait donc elle aussi : au `focus()` posé dans la même image que l'apparition du panneau, l'élément était encore caché et le navigateur ignorait l'appel.
- **Correction** : les transitions passent à `--duration-none` (0 s) sous `prefers-reduced-motion` ; les animations gardent `--duration-instant` pour que leur `animationend` parte encore. Test `e2e/keyboard-menus.spec.ts`.
- **Corrigé dans `e304214`**, pas encore publié.

### A02 Le tri de la liste, la palette de réactions et le menu des plateformes ne prennent jamais le focus

- **Critère** : 2.1.1 Clavier. **Gravité** : majeure.
- **Constat** : tout menu bâti sur `FixedMenu` (tri « Trier par film », « Réagir à … », logos de plateformes) s'ouvre au clavier sans y envoyer le focus, animations réduites ou non. Comme A01, le panneau vit en fin de page et Tab ne l'atteint pas. Même défaut pour la grille d'emojis du thème d'une soirée sur ordinateur.
- **Cause** : `useMenuFocus` posait le focus pendant que `fixedPopoverStyle` cachait encore le panneau, avant que sa position soit calculée.
- **Correction** : le focus attend la position, dans `FixedMenu.tsx` et `ThemeField.tsx`. Tests unitaires qui relèvent la visibilité du panneau au moment du `focus()`.
- **Corrigé dans `e304214`**, pas encore publié.

### A03 Échap ferme les menus mais perd le focus

- **Critère** : 2.4.3 Parcours du focus. **Gravité** : majeure.
- **Constat** : dans tous les menus bâtis sur `useMenuState` (menu du compte, Ajouter au calendrier, actions d'une liste, d'un groupe, tri des listes, ajout à une liste…), Échap ferme le menu et laisse le focus sur `<body>` : la personne repart du haut de la page.
- **Cause** : l'écouteur Échap de `useClickOutside` ferme le menu ; React le démonte avant que celui de `useMenuFocus`, qui rendait le focus, ne soit appelé.
- **Correction** : `useMenuState` et `FixedMenu` passent `returnFocusTo` à `useClickOutside`, comme `MovieCardKebab` le faisait déjà.
- **Corrigé dans `e304214`**, pas encore publié.

## Priorité moyenne

### A04 Les boutons de vote n'annoncent pas leur nombre de votes

- **Critère** : 1.3.1 Information et relations, 2.5.3 Étiquette dans le nom. **Gravité** : moyenne.
- **Constat** : le bouton affiche un pouce et un nombre, mais son nom accessible ne dit que « Voter pour Inception » : au lecteur d'écran, le score d'un film est introuvable.
- **Correction** : « Voter pour Inception, 3 votes » (`movies.list.voteCountOne` et `voteCountMany`).
- **Corrigé dans `e304214`**, pas encore publié.

### A05 Les compteurs des filtres du journal des versions manquent de contraste

- **Critère** : 1.4.3 Contraste. **Gravité** : moyenne.
- **Constat** : les nombres de « Nouveautés 74 », « Changements 78 »… tombent à 2,79:1 en clair et 3,39:1 en sombre, à cause d'une `opacity` posée sur un texte déjà atténué.
- **Correction** : l'opacité est retirée, le chiffre garde la couleur du libellé et sa police à chasse fixe.
- **Corrigé dans `e304214`**, pas encore publié.

## Priorité basse

### A06 Les flèches d'une rangée de films prennent le focus alors qu'elles sont cachées

- **Critère** : 2.4.7 Focus visible. **Gravité** : mineure.
- **Constat** : après la dernière affiche d'une rangée de l'accueil, Tab tombe sur la flèche « Faire défiler vers la droite », devenue désactivée et transparente : le focus disparaît de l'écran.
- **Correction** : les flèches sortent de l'ordre de Tab (`tabIndex={-1}`) ; au clavier, passer d'une affiche à l'autre fait déjà défiler la rangée.
- **Corrigé dans `e304214`**, pas encore publié.

### A07 La bannière d'état d'une soirée porte un rôle refusé

- **Critère** : 4.1.2 Nom, rôle et valeur. **Gravité** : mineure.
- **Constat** : `EventInfoBanner` posait `role="status"` sur un `<aside>`, combinaison que l'ARIA in HTML refuse.
- **Correction** : un `<div>` porte le rôle.
- **Corrigé dans `e304214`**, pas encore publié.

### A08 Le logo de l'en-tête est une cible de 32 px

- **Critère** : règle des 44 px d'`AGENTS.md` (2.5.5 en AAA). **Gravité** : mineure.
- **Correction** : `.brand` compose `expanded` de `tapTarget.module.css`, sans changer le dessin.
- **Corrigé dans `e304214`**, pas encore publié.

### A09 Le lien d'évitement peut s'afficher hors de l'écran

- **Critère** : 2.4.1 Contourner des blocs. **Gravité** : mineure.
- **Constat** : en `position: absolute`, le lien « Passer au contenu principal » apparaissait en haut du document, hors de la vue, quand le focus y revenait après un tour complet de la page.
- **Correction** : `position: fixed`.
- **Corrigé dans `e304214`**, pas encore publié.

## À décider

### A10 Les liens du pied de page sont petits au doigt

- **Critère** : règle des 44 px d'`AGENTS.md`. WCAG 2.1 AA ne l'exige pas, et l'espacement actuel (une ligne tous les 30 px environ) satisfait le 2.5.8 de WCAG 2.2 (24 px).
- **Constat** : sur iPhone, les 10 liens et boutons du pied de page (Installer l'app, GitHub, LinkedIn, Créer un compte, J'ai déjà un compte, Signaler un problème, Gérer les cookies, Journal des versions, nom de l'app) font 17 à 22 px de haut. La porte `check:architecture` ne les voit pas : ce sont des liens en ligne, sans taille déclarée.
- **Piste** : sous `(pointer: coarse)`, chaque lien prend `min-height: var(--tap-target-min)` et l'écart entre les lignes se réduit d'autant. Le pied de page grandit d'environ 150 px sur téléphone : changement visible, d'où la question.
