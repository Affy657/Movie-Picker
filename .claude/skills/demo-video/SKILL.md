---
name: demo-video
description: Refaire ou faire évoluer la vidéo de présentation du README (tournage Playwright de l'application, montage image par image, encodage MP4 et WebP). Déclenché avec « /demo-video », ou quand une feature livrée doit entrer dans la vidéo ou que le montage doit changer.
---

# Vidéo de présentation du README

La vidéo du README (`docs/screenshots/demo.webp`) se tourne dans l'application réelle, lancée en local, puis se monte image par image dans une page HTML. Rien n'est filmé à la main : refaire la vidéo, c'est relancer deux scripts, et la faire évoluer, c'est retoucher leur code. `docs/development.md` (section « Vidéo du README ») décrit l'installation ; ce skill dit comment travailler dessus.

## Ce que la vidéo doit être

Choix de l'utilisateur au fil des versions (décembre 2026), à respecter sans les redemander :

- un format marketing rythmé, où il se passe toujours quelque chose, pas une visite passive ;
- une soirée racontée en étapes numérotées, chacune avec une légende courte : un titre à un mot en couleur et une phrase dessous. Étapes actuelles : 1 créer la soirée, 2 inviter d'un lien (copié dans la fenêtre « Soirée créée », jamais dans une soirée vide), 3 la pioche filtrée (l'hôte propose un film depuis cette même fenêtre, pour que la soirée ne soit jamais montrée vide), 4 les amis qui arrivent un à un dans la liste des participants, 5 une invitée sans compte sur téléphone, 6 les propositions des amis, 7 les votes et les réactions, 8 la roue, 9 les logos des plateformes (un clic ouvre le film sur sa plateforme), 10 la note après le film ;
- puis un tour rapide de toutes les features, sans numéro, pour qu'un recruteur voie tout sans fouiller le site : Découvrir, fiche d'un film, listes, sondage de dates d'un groupe, page du groupe (envies communes, classement, historique bien rempli), réglages d'une soirée, notifications (arrivée en streaming), profil, apparence, mini-jeu Pop-corn, dossier technique, trois téléphones, et un écran de fin ;
- des zooms centrés sur ce que l'étape montre, jamais un cadrage approximatif ;
- le temps de lire : une légende reste à l'écran au moins deux secondes, une action qu'on doit comprendre n'est pas accélérée, seuls les temps morts le sont ;
- beaucoup de monde : une dizaine de participants, des propositions et des votes de plusieurs amis ;
- des téléphones au format des derniers iPhone (iPhone 17 Pro, plein écran comme l'application installée, Dynamic Island, barre d'état) ;
- aucune fenêtre ni notice qui masque l'écran sans raison : une notice se referme pendant le tournage et le montage coupe le moment où elle est ouverte ;
- jamais le bilan de l'année, jamais le top 500 Letterboxd ;
- une ouverture et une fin riches : mur d'affiches, logo, phrase d'accroche, captures de l'application en fenêtre et en téléphone, adresse `movie-picker.fr` à la fin ;
- une image nette : capture à 1,5 fois la taille de la page, et plusieurs exports (MP4 1080p, MP4 720p, version README).

## Fichiers

Tout vit dans `scripts/demo-video/` :

| Fichier | Rôle |
|---|---|
| `record.mjs` | le tournage : prépare les comptes, puis filme chaque plan dans Chromium |
| `session.mjs` | comptes (hôte, amis, invitée), appels à l'API (rejoindre, proposer, voter, réagir) |
| `history.mjs` | l'historique du groupe : six soirées passées créées par l'API puis antidatées dans la base, avec gagnant et notes, et des envies communes |
| `showcase.mjs` | les données du tour : favoris et bannière de l'hôte, sondage de dates du groupe, notifications d'arrivée en streaming, soirées du seed renommées |
| `recorder.mjs` | capture continue de l'écran par CDP, curseur dessiné dans la page, marques |
| `edit.mjs` | le montage : découpe des plans, légendes, mouvements de caméra, ordre des scènes |
| `stage.html`, `stage.js` | la scène de 1920 x 1080 rendue à un instant donné (fenêtre, téléphone, titres, mur d'affiches) |
| `compose.mjs` | rend chaque image de la scène et l'encode en MP4 |

## Préparer

1. Docker, MongoDB en replica set, l'API en Development avec une vraie clé TMDB (le faux TMDB n'a pas d'affiches ; la clé ne se commite jamais), le front servi sous `www.movie-picker.fr` : commandes dans `docs/development.md`. Dans le conteneur cloud : `nohup dockerd > /tmp/dockerd.log 2>&1 &`, puis `node scripts/mongo-replica-set.mjs --container mp-mongo --port 27017`, puis l'API et le front avec les variables de la section de `docs/development.md`.
2. Rien d'autre à préparer à la main : `record.mjs` connecte l'hôte (le compte de démonstration, renommé Adrien), crée les comptes des amis s'ils n'existent pas, les fait tous entrer dans le groupe du seed, vide la liste d'envies de l'hôte et la remplit, et supprime les soirées du seed créées par l'hôte (elles s'afficheraient en « prochaine soirée » sur l'accueil). La soirée du groupe reste. `history.mjs` et `showcase.mjs` écrivent aussi directement dans la base de développement par `mongosh` (soirées passées, notes, notifications, titres des soirées du seed) : le conteneur s'appelle `mp-mongo` et la base `moviepicker_dev`, sinon `DEMO_MONGO_CONTAINER` et `DEMO_MONGO_DATABASE`. Ces écritures ne se rejouent pas si les soirées passées existent déjà.

## Tourner

`pnpm run record:demo` tourne tout en une douzaine de minutes : la note ne s'ouvre qu'une fois la soirée commencée et l'API refuse une date passée, donc la soirée est programmée sept minutes après sa création et le plan de la note attend. Des noms en argument ne rejouent qu'une partie (`night`, `phone`, et les plans du tour : `explore`, `film`, `lists`, `group`, `settings`, `notifications`, `profile`, `appearance`, `popcorn`, `tech`) ; `phone` reprend la soirée du dernier `night`. `DEMO_TAKES=artifacts/demo/takesN` tourne dans un autre dossier, pour garder les plans précédents tant que les nouveaux ne sont pas vérifiés.

Chaque plan est un dossier d'images JPEG et un `take.json` : l'instant de chaque image et les marques. Vérifier un plan par une planche avant de monter, par exemple :

```bash
ffmpeg -pattern_type glob -i 'artifacts/demo/takes/join/*.jpg' -vf "select='not(mod(n\,8))',scale=320:-1,tile=5x5" -frames:v 1 /tmp/join.jpg
```

La capture se fait à 1,5 fois la taille de la page (`DEMO_SCALE`, par `--force-device-scale-factor`), pour que les gros plans restent nets en 1080p. À 2, Chromium ne suit plus dans le conteneur (une quinzaine d'images par seconde) ; à 1,5 il en garde environ 25.

## Ajouter ou changer un plan

Dans `record.mjs`, un plan s'écrit `await take(page, 'nom', async (rec) => { ... })`. Les gestes passent par le `director` (`click`, `hover`, `scrollBy`) pour que le curseur dessiné bouge comme une main ; sur téléphone, le curseur devient un rond de toucher qui n'apparaît qu'au tap. Avant et après chaque geste utile, `await rec.mark('nom', locator)` relève l'instant et, si on lui donne un élément, sa boîte : le montage coupe et cadre sur ces marques, jamais sur des secondes écrites à la main. Ce que font les amis passe par l'API (`session.mjs`), pendant que le plan tourne, pour que l'écran de l'hôte bouge en direct.

Un plan de téléphone se tourne dans `phonePage(context)` : écran de 402 x 874 (iPhone 17 Pro), marges de sécurité de 62 et 34 px posées par CDP comme dans l'application installée.

Un plan du tour s'ajoute dans `tour()` de `record.mjs` et dans la liste `TOUR` des deux scripts, puis comme scène dans `edit.mjs` (`tourScene(titre, phrase, plan)`). `fit(début, fin, secondes)` donne un morceau qui dure le temps voulu, quelle que soit la lenteur du plan brut.

## Monter

Dans `edit.mjs`, une scène prend un plan (`loadTakes` doit le connaître) et le découpe :

- `cut(take, pieces, { start, beats })` : `pieces` liste les morceaux du plan `[début, fin, vitesse]` en secondes du plan, `beats` les mouvements de caméra `[instant du plan, cadrage, durée]` ;
- `view(point, échelle)` cadre la fenêtre pour poser le point (en pixels de la page de 1280 x 800) en (960, 640), sous la légende ; `centre(plan, marque, [dx, dy])` donne le centre d'une marque ; `project` donne la position à l'écran d'un point de la page, pour un anneau (`rings`) posé sur un élément ;
- `step(n, 'Titre avec un *mot* en couleur', 'Phrase.')` pose la légende numérotée ; `flashes`, `enter`, `exit` et `overlap` règlent les transitions ;
- une scène `takes` pose plusieurs plans côte à côte (les téléphones), une scène `hero` compose l'ouverture et la fin (`brand` : logo, accroche, adresse, pastilles ; `items` : images figées d'un plan, `rate: 0`, avec une inclinaison `tilt`).

L'ordre des scènes est la fonction `timeline`. `pnpm run edit:demo -- --plan` liste les scènes et leur durée ; `pnpm run edit:demo -- 12.5 30` ne rend que ces instants dans `/tmp/stills/edit-NN.jpg`, pour régler un cadrage sans tout encoder (une image prend une seconde, la vidéo entière cinq minutes).

## Relire

Après l'encodage complet, relire toute la vidéo par une planche à une image par seconde, avec l'heure sur chaque image :

```bash
ffmpeg -i artifacts/demo/movie-picker.mp4 -vf "fps=1,scale=384:216,drawtext=text='%{pts\:hms}':x=4:y=4:fontsize=16:fontcolor=yellow:box=1:boxcolor=black,tile=6x8" -frames:v 2 /tmp/sheet-%d.jpg
```

Vérifier : chaque zoom centré sur son sujet, chaque légende lisible assez longtemps, aucune notice ni fenêtre parasite, aucune trace du bilan de l'année, des noms et des avatars partout où il y a des participants.

## Livrer

- Trois fichiers pour l'utilisateur, déposés dans le dossier du projet : le MP4 1080p du montage, un MP4 720p (`ffmpeg -i artifacts/demo/movie-picker.mp4 -vf scale=1280:-2:flags=lanczos -c:v libx264 -crf 20 -preset slow -movflags +faststart movie-picker-720p.mp4`), et la version README. Un aperçu trop compressé a déjà été jugé « pas très ouf » : ne jamais descendre sous ces réglages.
- Pour une vraie vidéo dans le README, GitHub ne lit que les vidéos glissées dans son éditeur web (10 Mo au plus sur un compte gratuit) ; un MP4 commité ne se lit pas. Ce dépôt ne peut se faire que par l'utilisateur, dans son navigateur.
- README : WebP animé à 880 px et 12 images par seconde avec `libwebp_anim` (commande dans `docs/development.md`) ; il doit rester sous 10 Mo, au-delà desquels GitHub peut ne plus afficher l'image (qualité 42 pour 2 min 09, à baisser si le montage s'allonge). Mettre à jour le texte alternatif de l'image dans `README.md` quand les scènes changent.
- Commit `docs(readme): ...` avec les scripts et `docs/screenshots/demo.webp`, sur une branche ; master seulement sur le go de l'utilisateur. Rien à déployer : seul le README change.

## Pièges connus

- Les marques sont horodatées sur l'horloge de la capture (`metadata.timestamp` du screencast, en secondes depuis l'epoch) : ne pas les recaler sur l'arrivée de la première image, elles glisseraient de plusieurs dixièmes de seconde.
- Le curseur est un `popover` pour passer au-dessus des `<dialog>` de l'application.
- `crypto.randomUUID` n'existe pas en http hors `localhost` : `polyfillInsecureOrigin` le remplace dans la page.
- La page d'un groupe affiche la carte « Votre année » (bilan) : le plan la masque avant de tourner, et la première image peut encore la montrer, d'où le montage qui commence le plan après 0,8 s.
- Un clic sur un logo de plateforme ouvrirait un onglet : le plan neutralise les liens `target="_blank"` avant de cliquer.
- Le `title` natif d'un élément (info-bulle du navigateur) n'apparaît pas dans la capture.
- La fenêtre du montage affiche la page de 1280 px sur 1560 px : un point de la page est multiplié par 1,21875, `view` et `project` s'en chargent.
- Le flou derrière les fenêtres (`--backdrop-blur-overlay`) fait tomber la capture en 1,5x à une dizaine d'images par seconde et ralentit tout le plan : `DEMO_STYLE` le remplace pendant le tournage par un voile plus sombre.
- Le plan `appearance` change l'accent et le thème du compte de l'hôte puis remet le bleu et le sombre : s'il s'arrête en route, les plans suivants sortent dans la mauvaise couleur, relancer `appearance`.
- Les pastilles de plateforme de l'accueil sont des onglets (`role="tab"`), les réponses d'un sondage des boutons radio.
- Les soirées passées créées par `history.mjs` envoient aux membres des notifications « X vous attend » : `showcase.mjs` vide la boîte de l'hôte, et le plan des notifications pose ses arrivées en streaming juste avant de tourner.
