# Changelog

Toutes les évolutions notables de Movie Picker sont consignées dans ce fichier.

Le format s’appuie sur [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le
projet suit le [versionnage sémantique](https://semver.org/lang/fr/) (SemVer). Chaque
version publiée est associée à un tag Git et à une release GitHub.

## [Non publié]

### Fixed

- **Soirée en direct** : recharger la page plusieurs fois de suite ne coupe plus les mises à jour en direct.
- **Site en anglais** : les thèmes et les sagas s’affichent plus vite à l’ouverture de l’accueil.
- **Avertissements de contenu** : ils manquent moins souvent sur une fiche, l’application attend un peu plus quand le service qui les donne est lent.

## [1.94.7] - 2026-12-23

### Changed

- **Mot de passe changé ou réinitialisé** : les assistants connectés à votre compte sont déconnectés eux aussi, comme vos appareils. Vous pouvez les reconnecter ensuite.
- **Export de vos données** : le fichier contient aussi les assistants connectés à votre compte.

### Fixed

- **Invité sans compte** : se connecter avec Google ou GitHub fonctionne, et vos votes et vos notes vous suivent.
- **Première connexion avec Google ou GitHub** : si quelqu’un avait ouvert un compte avec votre adresse sans la confirmer, il perd tout accès à ce compte.

## [1.94.6] - 2026-12-23

### Changed

- **Rangées de films** : la première ouverture d’une rangée par genre, par thème ou par plateforme demande moins d’attente.

## [1.94.5] - 2026-12-23

### Fixed

- **Accueil sur téléphone** : la page ne saute plus quand l’image du film mis en avant arrive. Sa place est gardée dès le début.
- **Rangées de films** : une rangée que personne n’a ouverte récemment, comme un genre ou un filtre, s’affiche plus vite.

## [1.94.4] - 2026-12-23

### Changed

- **Import Letterboxd** : un film que Letterboxd nomme par son titre anglais est ajouté directement. Il ne reste à confirmer que les vrais doutes.

## [1.94.3] - 2026-12-23

### Fixed

- **Note Letterboxd des films** : elle s’affiche de nouveau sur les fiches, d’où elle avait disparu depuis la mi-décembre.

## [1.94.2] - 2026-12-23

### Changed

- **Page technique** : le point sur l’architecture montre les quatre projets du serveur et ce que chacun a le droit d’utiliser.

## [1.94.1] - 2026-12-23

### Changed

- **Confirmer une ancienne adresse** : les comptes créés avant le 26 novembre n’avaient jamais reçu d’e-mail de confirmation. Ils en reçoivent un, une seule fois, avec un lien valable 30 jours.

## [1.94.0] - 2026-12-23

### Added

- **L’import Letterboxd continue sans vous** : la synchronisation et l’import du fichier Letterboxd avancent même si vous fermez la page. L’avancée s’affiche dans la fenêtre d’import, dans les réglages et sous le titre de vos listes. Si un service ne répond plus, l’import reprend tout seul là où il en était.

### Changed

- **Letterboxd : ce qui est importé est enfin dit** : la synchronisation prend toute votre watchlist, mais seulement vos derniers films vus, car Letterboxd ne laisse pas lire les autres. La fenêtre de connexion, les réglages et la page Films vus l’expliquent, et proposent d’importer le fichier qui les contient tous.

### Fixed

- **Vos derniers films vus sur Letterboxd arrivent à nouveau** : depuis la mi-décembre, la synchronisation n’en ajoutait plus aucun.

## [1.93.1] - 2026-12-23

### Changed

- **Profil d’un compte suspendu** : il n’est plus visible des autres membres et n’apparaît plus dans la recherche, jusqu’à la réactivation du compte. Ses soirées, ses listes et ses notes restent en place.
- **Console d’administration** : ce qui reste à traiter vient en premier, une règle doit être choisie avant de suspendre un compte ou de retirer une photo, et le journal nomme le compte concerné. Les chiffres se lisent sur 7, 30 ou 90 jours avec l’écart à la période précédente, et la liste des comptes a des onglets, dont « Suspendus », et un seul menu pour l’ordre et la date.
- **Alertes d’administration** : le compte administrateur est aussi prévenu quand une notification de soirée n’a pas pu partir.

## [1.93.0] - 2026-12-23

### Added

- **Changer d’adresse e-mail** : dans Paramètres / Connexion et sécurité, demandez une nouvelle adresse et ouvrez le lien reçu dans cette boîte. L’ancienne reste en place jusque-là, puis elle est prévenue du changement.
- **Alertes de sécurité par e-mail** : vous êtes prévenu quand votre mot de passe change, quand une passkey est ajoutée ou supprimée, et quand la double authentification est désactivée.

### Changed

- **Des e-mails plus clairs** : tous les e-mails de Movie Picker ont une nouvelle présentation, plus lisible sur téléphone, et suivent le mode sombre de votre messagerie.
- **Mot de passe oublié** : l’e-mail prévient que la connexion avec Google ou GitHub et vos passkeys seront retirées, avant que vous ne choisissiez un nouveau mot de passe.

### Fixed

- **« Renvoyer l’e-mail » dit ce qui se passe** : si l’e-mail de confirmation n’est pas parti, ou s’il est trop tôt pour en redemander un, la page le dit au lieu d’annoncer un envoi.
- **Alertes d’administration** : le compte administrateur est prévenu quand un e-mail de modération n’est pas parti.

## [1.92.1] - 2026-12-23

### Fixed

- **Le badge de soutien n’est plus perdu** : un don fait avant d’avoir confirmé l’adresse e-mail du compte est gardé, et le badge apparaît dès que l’adresse est confirmée. Un compte relié à Google avec sa propre adresse Gmail n’a plus rien à confirmer.

## [1.92.0] - 2026-12-22

### Added

- **Alertes d’administration** : le compte administrateur reçoit une notification quand une photo est signalée ou qu’un compte est créé, et peut couper chacune dans ses réglages.

## [1.91.3] - 2026-12-22

### Changed

- **Prochaine soirée d’un groupe** : quand toutes les affiches ne tiennent pas, un « +2 » dit combien d’autres films sont proposés.

### Fixed

- **Une vingtaine de défauts d’affichage** : sur tablette, « Mes groupes » n’est plus caché par la recherche en haut de page ; un menu ouvert vers le haut ne passe plus sous l’en-tête ; sur téléphone, un nom long ne recouvre plus le score d’un film ; le retour vers l’accueil reste lisible sur l’image d’un film ; et d’autres textes coupés, boutons serrés ou éléments mal alignés sont remis en place.

## [1.91.2] - 2026-12-22

### Changed

- **Tous les films de la soirée sur l’accueil** : quand une soirée a plusieurs films gagnants, l’accueil les montre tous, chacun avec son affiche, sa durée, sa note et sa bande-annonce, au lieu du premier seulement.

## [1.91.1] - 2026-12-22

### Changed

- **L’historique d’un groupe montre tous les films d’une soirée** : quand vous en avez vu plusieurs, chacun a son affiche, sa note moyenne et la vôtre, et l’on voit lequel reste à noter. Dans Mes soirées, la note d’une soirée à plusieurs films devient la moyenne de tous ses films, au lieu de celle du premier.

## [1.91.0] - 2026-12-22

### Added

- **Notifications en échec** : la console d’administration liste les notifications de soirée qui n’ont pas pu partir, qui se relancent ou s’écartent d’un clic.

## [1.90.3] - 2026-12-22

### Fixed

- **Cadres de profil entiers** : le bord du cadre d’une photo de profil n’est plus rogné dans la fenêtre « Inviter des amis », dans la recherche de membres d’une liste ou d’un groupe, ni dans la liste des films d’une soirée.

## [1.90.2] - 2026-12-22

### Changed

- **Pied de page à jour** : il gagne une colonne Films (au cinéma, les plus proposés, thèmes, sagas, top 500 Letterboxd), les liens vers Mes groupes et vers la page Claude et ChatGPT, et cite JustWatch, la source des disponibilités en streaming.

## [1.90.1] - 2026-12-22

### Changed

- **Des affiches de la même taille sur l’accueil** : toutes les rangées de films montrent leurs affiches à la même taille, et « Les plus proposés » se présente comme le Top 10.

## [1.90.0] - 2026-12-22

### Added

- **Créer une soirée et lancer le tirage depuis Claude ou ChatGPT** : l’assistant crée une soirée, seul ou dans un de vos groupes qu’il prévient, puis tire le film gagnant d’une soirée dont vous êtes l’hôte, toujours après vous avoir demandé ; sa carte montre le film gagnant en grand, avec les autres films en dessous.

## [1.89.0] - 2026-12-22

### Added

- **Modération des photos** : la console d’administration liste les photos de profil et les bannières signalées, qui se retirent ou se classent en indiquant la règle enfreinte, et permet de suspendre un compte ; le membre concerné reçoit le motif par e-mail, et les règles des photos sont publiées dans les mentions légales.

## [1.88.0] - 2026-12-22

### Added

- **Movie Picker dans ChatGPT** : ChatGPT peut maintenant se connecter à votre compte, comme Claude. La page des assistants donne les étapes pour l’un et pour l’autre.

## [1.87.0] - 2026-12-22

### Added

- **Console d’administration** : une page réservée à l’administrateur du site, ouverte seulement par passkey, montre l’usage des 30 derniers jours, la liste des comptes avec leurs adresses masquées et un journal des accès dont toute retouche se voit.

## [1.86.2] - 2026-12-21

### Changed

- **Dossier technique** : la page /tech décrit le temps réel tel qu’il fonctionne désormais, suivi par change stream plutôt que relu en base.

## [1.86.1] - 2026-12-21

### Changed

- **Soirées en direct plus réactives** : une soirée ouverte se met à jour dès qu’un ami agit, et « Déconnecter les autres appareils » prend effet plus vite.

### Fixed

- **Compte créé depuis une place d’invité** : vous restez connecté, l’application ne vous déconnecte plus quelques instants après la création du compte.

## [1.86.0] - 2026-12-21

### Added

- **Objectifs de service sur la page d’état** : la page /statut montre, sur les 28 derniers jours, la part des requêtes réussies et de celles servies en moins d’une demi-seconde, face aux objectifs du service, avec le budget d’erreur qu’il reste et sa courbe jour après jour.

## [1.85.4] - 2026-12-21

### Fixed

- **Notifications de soirée plus fiables** : une notification qui n’a pas pu partir (film proposé, film tiré, soirée déplacée ou annulée, nouvelle soirée du groupe) est renvoyée quelques minutes plus tard, sans jamais arriver deux fois.

## [1.85.3] - 2026-12-21

### Changed

- **Dossier technique** : les seuils bloquants de la page /tech montrent aussi le score de mutation exigé sur le domaine et le nombre de tests de propriétés.

## [1.85.2] - 2026-12-21

### Security

- **Les scripts et styles inattendus sont signalés** : chaque page remonte désormais tout script ou style qui n’en fait pas partie, première étape avant de les bloquer. Le code et le site de recette passent aussi chaque semaine sous des outils d’analyse de sécurité automatiques.

## [1.85.1] - 2026-12-21

### Changed

- **Moins d’erreurs quand un service de films flanche** : quand la base de films, Letterboxd ou l’envoi d’e-mails répond mal un court instant, l’application réessaie d’elle-même au lieu d’afficher une erreur, sans jamais envoyer deux fois le même e-mail.

## [1.85.0] - 2026-12-21

### Added

- **Cartes Movie Picker dans Claude** : quand Claude vous montre une soirée, ses films s’affichent en affiches avec leur note, leur durée et qui les a déjà vus. Vous votez pour ou contre et marquez un film vu d’un geste, et un second geste l’annule. Une recherche de films propose chaque résultat dans votre soirée, et une soirée terminée vous laisse noter le film gagnant.

## [1.84.3] - 2026-12-21

### Changed

- **Note des films toujours visible** : partout où un film montre son année et sa durée, sa note suit, dans le même ordre et au même format (« 2021, 2h35, 4,1/5 »), y compris sur l’accueil et à l’import Letterboxd.

## [1.84.2] - 2026-12-21

### Changed

- **Fiches de film et affiches plus rapides** : elles arrivent plus vite, surtout quand vous rouvrez une fiche déjà vue.

## [1.84.1] - 2026-12-18

### Fixed

- **Connexion gardée sur iPhone** : l’application ne vous déconnecte plus quand vous ne l’avez pas ouverte depuis plus d’une semaine.

## [1.84.0] - 2026-12-18

### Added

- **Movie Picker dans Claude** : une page explique comment connecter Claude à votre compte, ce qu’il peut lire et faire, avec des exemples de demandes. Claude vous demande désormais votre accord avant de proposer un film, voter, marquer un film vu ou le noter. La politique de confidentialité dit ce que Movie Picker garde d’un assistant connecté.

## [1.83.1] - 2026-12-18

### Changed

- **Réouverture plus rapide** : l’app garde les données de votre compte d’une visite à l’autre (vos soirées, votre liste, vos groupes). Elles s’affichent dès l’ouverture, se mettent à jour aussitôt et s’effacent à la déconnexion.
- **Recherches et fiches de film plus rapides** : une recherche déjà faite et une fiche déjà ouverte reviennent sans attendre, et la page « À voir » affiche plus vite les plateformes de vos films.

## [1.83.0] - 2026-12-18

### Added

- **Un accueil qui ne s’arrête plus** : le Top 10 ouvre la page, puis des dizaines de rangées défilent au fil de la page (plateformes, cinéma, thèmes, genres, décennies, les mieux notés), avec vos rangées personnelles glissées entre elles et, de temps en temps, un film récent en grand. Des pastilles en haut (genre, thème, plateforme, décennie) filtrent tout l’accueil sur place et se combinent, par exemple « Horreur, Netflix, Années 90 ».

## [1.82.0] - 2026-12-18

### Added

- **Bilans des années passées** : chaque bilan de l’année reste accessible depuis l’Historique, dans Mes soirées pour le vôtre et sur la page du groupe pour celui du groupe. Le bilan est figé le 1er janvier et ne bouge plus ensuite, même si une soirée de l’année est modifiée ou supprimée.

### Changed

- **Bilan de l’année rangé** : il n’apparaît plus dans le menu du compte ni en carte sur la page du groupe, seulement dans l’Historique.

## [1.81.5] - 2026-12-18

### Fixed

- **Logo de la barre du haut** : l’animation du clap, jouée quand la souris passe sur le logo, ne finit plus par un petit saut.

## [1.81.4] - 2026-12-18

### Changed

- **« Compléter » sur la carte du profil** : pour qui n’a jamais commencé le parcours d’accueil, le bouton de la carte « Finir mon profil » s’appelle « Compléter » au lieu de « Reprendre ».

## [1.81.3] - 2026-12-18

### Changed

- **Mettre son profil à jour** : la carte « Finir mon profil » de l’accueil s’affiche aussi aux membres qui ont encore une ancienne photo de profil (robot, emoji ou initiales) ou pas de bannière. « Reprendre » mène directement à l’étape qui manque.

## [1.81.2] - 2026-12-18

### Changed

- **Recherche dans la barre du haut** : sur ordinateur, la barre du haut n’affiche plus qu’une loupe, comme sur téléphone. Elle ouvre la même fenêtre de recherche, et le raccourci Ctrl K (⌘ K sur Mac) marche toujours.

### Fixed

- **Textes bien centrés** : le texte des champs de recherche, des boutons, des liens du menu et des pastilles n’était pas centré en hauteur et remontait d’un à deux pixels. Il est maintenant centré partout.

## [1.81.1] - 2026-12-18

### Changed

- **L’accueil ne saute plus pendant son chargement** : le haut de la page garde la place de votre prochaine soirée, et la rangée « Pour vous » apparaît d’abord en gris, au lieu de pousser les films plus bas une fois chargés.

### Fixed

- **Le mur d’affiches couvre tout le fond** : en haut de l’accueil et sur les pages de connexion et d’inscription, un coin du fond pouvait rester vide pendant que les affiches glissaient, surtout sur grand écran. Le mur remplit désormais tout l’espace, quelle que soit la taille de l’écran.

## [1.81.0] - 2026-12-18

### Added

- **Connecter Claude à votre compte** : ajoutez Movie Picker comme connecteur dans Claude, et il peut consulter vos soirées, vos groupes et vos listes, chercher un film, puis proposer, voter, marquer un film vu ou le noter à votre place si vous l’y autorisez. Rien ne se supprime par ce biais. L’adresse à ajouter et la liste des assistants connectés, avec de quoi leur retirer l’accès, sont dans Paramètres, Connexion et sécurité.

## [1.80.0] - 2026-12-18

### Added

- **Le film s’ouvre sur sa plateforme** : sur la fiche d’un film, chaque logo de plateforme ouvre directement le film chez elle, « Canal+ avec HBO Max » s’affiche quand un abonnement Canal+ le donne, et « Location et achat » liste chaque boutique avec son prix.

## [1.79.0] - 2026-12-18

### Added

- **Savoir qui a déjà vu un film** : dans la fenêtre « Proposer un film », chaque résultat indique les participants de la soirée qui l’ont déjà vu. Sur la page d’un film, une ligne nomme ceux de vos amis (personnes suivies et membres de vos groupes) qui l’ont vu et ouvre la liste de leurs notes. Les membres qui cachent leurs films vus n’y apparaissent pas.

### Changed

- **Un film choisi dans la recherche ouvre sa page** : l’aperçu de la fenêtre « Proposer un film » disparaît. Un clic sur un résultat, ou un film pioché, ouvre la page du film, d’où « Proposer à la soirée » l’ajoute.

## [1.78.0] - 2026-12-18

### Added

- **Ranger une soirée dans un groupe après coup** : dans Mes soirées, le menu d’une soirée terminée que vous avez créée propose « Ajouter à un groupe », ou « Changer de groupe ». Une soirée faite avant la création du groupe peut ainsi rejoindre son historique, sans prévenir les membres. Les cartes de l’historique affichent le nom de leur groupe.

### Changed

- **Le classement et le bilan d’un groupe ne comptent que ses soirées** : les soirées faites ailleurs par ses membres n’entrent plus dans leurs chiffres.

## [1.77.0] - 2026-12-17

### Added

- **Un accueil qui suit votre prochaine soirée** : le haut de l’accueil montre votre prochaine soirée, avec son état, sa date, qui vient et le bouton utile à ce moment-là : proposer un film, voter, lancer la roue, ouvrir la soirée ou noter le film. Une fois le film choisi, il s’affiche avec sa bande-annonce. Sans soirée prévue, l’accueil demande « On regarde quoi ce soir ? » et propose d’en créer une.

### Changed

- **Une seule recherche** : le champ de recherche de l’accueil laisse sa place à celle de la barre du haut, la même sur toutes les pages, en champ sur grand écran et en loupe sur téléphone.
- **Mes groupes dans la barre** : l’onglet rejoint la barre du haut sur ordinateur et prend la place de Profil dans la barre du bas sur téléphone, avec le nombre d’invitations en attente. Le profil reste accessible depuis l’avatar.

## [1.76.1] - 2026-12-17

### Fixed

- **Les barres du bas restent en bas sur iPhone** : sur Safari, en descendant une page, la barre de navigation et le bouton « Proposer un film » pouvaient remonter au milieu de l’écran et défiler avec la page tant que la barre du haut était cachée.

## [1.76.0] - 2026-12-17

### Added

- **L’historique de l’état du service** : la page « État du service » montre désormais les 90 derniers jours, une barre par jour pour le site, l’API et la base de données, avec la part du temps où chacun a répondu. Un survol ou un appui sur une barre détaille la journée : durée d’indisponibilité, heures de l’incident, version servie. Suivent le temps de réponse de l’API jour par jour et la liste des incidents. Les relevés partent toutes les cinq minutes à partir de cette version, l’historique se remplit donc au fil des jours.

## [1.75.1] - 2026-12-17

### Security

- **Des versions vérifiables** : chaque nouvelle version publiée sur GitHub est accompagnée de la provenance signée de son build et de la liste des composants du site et de l’API. N’importe quel fichier du site peut ainsi être comparé à ce qui a été construit, et la production refuse une image de l’API qui ne porte pas cette signature.

## [1.75.0] - 2026-12-16

### Added

- **Toutes les suggestions thématiques sur une page** : 25 nouveaux thèmes rejoignent les 11 existants, des films de Noël au cinéma coréen en passant par les westerns, les voyages dans le temps, les huis clos ou les grandes fresques. Sur l’accueil, ils défilent en une rangée qui commence par le thème de la saison (Noël en décembre, Saint-Valentin, vacances d’été, frissons d’octobre), et « Voir les 36 thèmes » ouvre une page qui les range par familles, avec une recherche par nom, comme celle des sagas.

## [1.74.2] - 2026-12-16

### Changed

- **Les plateformes de streaming par leur logo** : sur l’accueil, la rangée « Ce soir en streaming » montre Netflix, Prime Video, Disney+, Canal+ et Apple TV par leur logo en couleurs, en clair comme en sombre. Apple TV+ s’appelle désormais Apple TV, comme chez Apple, et les mentions légales précisent que ces marques appartiennent à leurs propriétaires.

## [1.74.1] - 2026-12-16

### Changed

- **Un classement « Les plus proposés » plus récent** : il ne compte plus que les films proposés en soirée ces six derniers mois et s’arrête aux 10 premiers. L’accueil n’affiche plus le nombre de soirées à côté de chaque film.

## [1.74.0] - 2026-12-16

### Added

- **Documentation de l’API en ligne** : une nouvelle page en anglais, ouverte depuis le dossier technique, décrit chacune des routes de l’API avec ses paramètres, ses réponses, les codes d’erreur qu’elle peut renvoyer, un exemple de réponse et un exemple curl, et permet d’essayer directement les lectures publiques avec des valeurs déjà remplies. Chaque route a son propre lien à partager, et une section retrace ce qui a changé dans l’API d’une version à l’autre. Le contrat OpenAPI complet se télécharge depuis la page.

### Fixed

- **Les photos de profil ne se chevauchent plus** : dans les rangées de photos (soirées, groupes, films vus), sur l’axe des notes du bilan et dans la mosaïque d’un groupe, un cadre d’avatar ne déborde plus sur les photos voisines. Les initiales qui remplacent une photo gardent aussi la même taille par rapport au cercle, quelle que soit la taille de l’avatar.

## [1.73.0] - 2026-12-14

### Added

- **Pop-corn change de salle à chaque film** : la séance commence dans une salle bleue, passe au palace rouge et or pour le deuxième film, puis au cinéma en plein air pour le troisième, chaque fois avec un nouveau film. Le rideau s’ouvre et se referme, le public remplit la salle, lève les bras au grand final et sursaute devant un film d’horreur, une ouvreuse passe avec sa lampe, et la salle prend la couleur du film projeté. La vitesse plafonne un peu plus tôt : au-delà, la partie devient une épreuve d’endurance.

## [1.72.0] - 2026-12-14

### Added

- **Une app installée qui s’ouvre comme une vraie app sur iPhone et iPad** : plus d’écran blanc au lancement, mais le logo sur un fond clair ou sombre selon le thème de l’appareil (pour en profiter, retirez l’icône puis ajoutez-la de nouveau à l’écran d’accueil). L’icône affiche aussi le nombre de notifications non lues.
- **Ajouter une soirée à Calendrier sur iPhone** : le choix Apple Calendar ouvre directement la fiche d’ajout de Calendrier, y compris depuis l’app installée.
- **Des notifications qui arrivent même quand l’app dort** : sur iPhone et iPad récents, le système affiche la notification lui-même si l’app installée ne répond pas.
- **Des boutons qui se comportent comme ceux d’une app** : un appui long sur un bouton, un onglet ou la barre de navigation ne sélectionne plus le texte et n’ouvre plus le menu des liens.
- **Un guide d’installation à jour pour iOS 26** : sur iPhone, le bouton Installer l’app explique en quatre étapes où trouver Partager, désormais rangé derrière ⋯ dans Safari.

## [1.71.0] - 2026-12-14

### Added

- **Encore plus de vie** : la page s’ouvre en fondu et l’icône de l’onglet touché rebondit, la cloche se balance quand une notification arrive, À voir, Vu et Favori rebondissent sur la fiche d’un film comme l’œil « déjà vu » en soirée, une coche apparaît quand un lien est copié, les chiffres d’un groupe défilent à l’arrivée et un film retiré de votre liste s’efface pendant que les autres remontent. Sur Android, le téléphone vibre aussi sur ces gestes, sur les interrupteurs et les choix, et quand une feuille glissée vers le bas va se fermer.

## [1.70.0] - 2026-12-14

### Added

- **Un accueil qui présente l’app** : sans compte, l’accueil explique en une phrase ce que fait Movie Picker, montre un extrait de la vidéo de présentation qui tourne en boucle (sans son, avec un bouton pause) et ouvre la vidéo entière de 2 minutes en un clic. La page « Comment ça marche » l’ouvre aussi, et sa FAQ dit enfin qu’aucun compte n’est nécessaire pour rejoindre une soirée.

## [1.69.4] - 2026-12-14

### Fixed

- **Des petits défauts d’affichage corrigés** : le thème d’une soirée garde ses accents (COMÉDIE), les rangées Vidéos et Distribution d’une fiche film gardent leur marge sur téléphone une fois défilées, et un lien en forme de bouton a la même hauteur qu’un bouton à côté.
- **La carte de votre prochaine soirée, à l’accueil sur téléphone, est la même que dans Mes soirées**, avec son titre sur deux lignes au besoin et « En ce moment » pendant la soirée. Le compte à rebours dit « Dans 2 j » au lieu de « Commence dans 2 j ».
- **Mes soirées et Paramètres affichent leur titre** en haut de page, comme les autres pages.
- **Des textes plus nets** : la liste « À voir » porte ce nom partout (profil, accueil, réglage de visibilité), les notifications disent simplement ce qui s’est passé, sans emoji (« Alice a rejoint la soirée », « La soirée commence dans une heure »), le bilan Letterboxd accorde ses pluriels (« 1 film ajouté »), on écrit « récap » partout, la date d’un film à venir s’écrit en entier (« Le 20 décembre, vous regardez »), et quelques phrases qui répétaient l’écran ont disparu.
- **Plus de cadre dans un cadre** : la fenêtre des cookies pose ses trois catégories à plat, l’analyse derrière un interrupteur, et dans Connexion et sécurité, « Adresse non confirmée » s’affiche sous l’adresse, le bouton pour renvoyer le courriel à côté.
- **Les liens de retour disent où ils mènent** : « Accueil », le nom du groupe ou du membre, ou la page d’où vous venez (« Mes listes », le titre d’un film), au lieu d’un simple « Retour ». Ils ramènent à cette page, filtres et défilement compris.
- **Les bons accords sur la page d’un groupe** : « Vous et Bob n’avez pas encore rejoint », « Vous, Léa et Sam venez ». Le badge du film gagnant dit « Gagnant » en entier, et la liste des membres prévenus d’une soirée ne vous compte plus.

## [1.69.3] - 2026-12-14

### Changed

- **Installer l’app** : le lien du pied de page porte une icône, comme Code source et LinkedIn.

### Fixed

- **Menus utilisables au clavier** : le menu d’actions d’un film, le tri de la liste des films et le choix d’emoji d’un thème placent le focus sur leur premier choix dès l’ouverture, y compris quand l’appareil demande moins d’animations, et Échap le rend au bouton qui les a ouverts, dans tous les menus de l’application. Au lecteur d’écran, chaque bouton de vote annonce aussi son nombre de votes, et les compteurs du journal des versions se lisent mieux.

## [1.69.2] - 2026-12-14

### Changed

- **Des pages plus légères** : les plateformes où voir les films de votre liste « À voir » arrivent plus vite, et l’accueil, la connexion comme les profils chargent leurs petites affiches à la bonne taille, jusqu’à 400 Ko de moins sur téléphone.
- **Une fiche film qui ne saute plus** : les notes et les boutons restent en place pendant le chargement, le classement du top 500 et les avertissements se rangeant sous les boutons.

## [1.69.1] - 2026-12-14

### Security

- **Retirer une passkey ou détacher Google ou GitHub demande une connexion récente**, mot de passe ou non : sur une session ouverte depuis plus de dix minutes, l’application demande de se reconnecter d’abord.
- **Un invité sans compte ne peut plus être nommé co-hôte.** Un ami qui a rejoint la soirée avec son compte peut toujours l’être.
- **Le lien qui permet à un invité de revenir dans sa soirée n’est plus conservé dans les journaux du serveur.**

## [1.69.0] - 2026-12-13

### Added

- **Une app plus vivante** : les boutons s’enfoncent sous le doigt, le chiffre d’un vote roule, le classement glisse quand un film change de place et un film qu’un ami vient de proposer ou de voter s’éclaire. Les réactions apparaissent en rebondissant, les fenêtres et les feuilles se referment en douceur, le trait des onglets glisse et l’affiche d’un film vole jusqu’à sa fiche. Sur Android, le téléphone vibre brièvement au vote, aux réactions, à la proposition d’un film et à chaque part de la roue ; le réglage Vibrations, dans Apparence, les coupe. Tout reste immobile si votre appareil demande moins d’animations.

## [1.68.0] - 2026-12-13

### Added

- **Plus d’infos sur la page d’un film** : la date de sortie en France, et « Au cinéma le… » pour un film pas encore sorti, le box-office et les studios. Pour une série, la chaîne, son statut (en cours, terminée, annulée) et la date du prochain épisode.

### Changed

- **Haut de la page d’un film désencombré** : un seul gros bouton Proposer, puis À voir, Vu, Favori, Listes et Partager en icônes sur une rangée. La bande-annonce se lance depuis l’affiche, les infos tiennent sur une ligne et les pastilles (top 500, avertissements) sur une autre. Le texte se lit mieux sur les fonds clairs, et chaque plateforme n’apparaît plus qu’une fois parmi les logos de streaming.

## [1.67.4] - 2026-12-13

### Changed

- **Dossier technique réécrit** : il se lit comme une documentation et tient en trois fois moins de place. Il couvre la pile, l’architecture, six points techniques avec leur schéma et leurs liens vers le code, la sécurité, l’exploitation, les seuils qui bloquent une livraison et les choix techniques avec leur contrepartie.

## [1.67.3] - 2026-12-13

### Changed

- **Pop-corn, la saga spatiale** : le texte qui défile dans les étoiles devient un film à part entière, avec une histoire bien plus longue sur le retour du pop-corn. Le film de science-fiction garde sa planète, sans texte.
- **Quelques clins d’œil dans Pop-corn** : un vélo passe devant la pleine lune, un rocher poursuit un explorateur dans les montagnes et un aileron tourne autour du galion.

## [1.67.2] - 2026-12-13

### Changed

- **Page de connexion revue** : elle reprend la mise en page de l’inscription, avec les affiches du moment en fond et le formulaire en feuille sur téléphone. Clé d’accès, Google et GitHub passent sous le formulaire.
- **Affiches de fond plus variées** : sur l’accueil, la connexion et l’inscription, le mur d’affiches montre quatre fois plus de films, mélangés pour qu’une même affiche ne revienne pas juste à côté.

## [1.67.1] - 2026-12-13

### Changed

- **Création d’une soirée plus simple** : la fenêtre ne demande plus que la date, avec qui (sans groupe ou un groupe, avec qui sera prévenu) et le nom. Les réglages restent repliés sous une ligne qui les résume, rangés en quatre groupes (participation, films acceptés, tirage, présentation), avec une phrase d’aide pour ceux qui ne s’expliquent pas seuls.
- **Paramètres d’une soirée alignés sur la création** : mêmes blocs et mêmes groupes de réglages, toujours dépliés, sans feuille séparée sur téléphone.
- **Thème imposé et ambiance s’ouvrent sur place** : plus de panneau qui déborde de la fenêtre ni de feuille par-dessus une feuille.
- **Fenêtre « Soirée créée » à plat** : le menu « Ajouter au calendrier » s’y déplie en entier, Outlook et Apple Calendar compris.
- **Sélecteurs redessinés** : les choix entre quelques options prennent un style en rail, dans toute l’application.

## [1.67.0] - 2026-12-13

### Added

- **Rejoindre une soirée sans compte** : un prénom suffit pour entrer dans une soirée et y faire comme les autres (proposer, voter, réagir, noter). Un lien pour revenir retrouve votre place depuis un autre appareil ou navigateur, et ouvert depuis Snapchat ou Instagram, la soirée propose d’abord de passer dans Safari ou Chrome. Créer un compte ou se connecter ensuite garde la soirée, les votes et les notes. Une place d’invité s’oublie 90 jours après la dernière visite.

## [1.66.2] - 2026-12-13

### Changed

- **Un nouveau badge Soutien** : à côté du pseudo, le badge des personnes qui ont fait un don prend la forme d’un ticket de cinéma, aligné sur le nom.

## [1.66.1] - 2026-12-13

### Changed

- **Pop-corn aussi corsé sur téléphone que sur ordinateur** : sur téléphone, la salle est la même que sur ordinateur, en plus petit, et l’écran du jeu va d’un bord à l’autre. Les obstacles arrivent avec la même avance, alors qu’on avait jusqu’ici un quart de temps en moins pour les voir venir.

### Fixed

- **Pop-corn et classement entre amis** : ouvrir le profil d’un ami depuis le classement ferme maintenant la fenêtre du jeu.
- **Score de Pop-corn lisible** : le score, le record et la série restent lisibles quand ils passent sur la lumière d’une applique.

## [1.66.0] - 2026-12-13

### Added

- **Une nouvelle roue pour le tirage** : la roue reprend les couleurs de l’application, avec une couronne d’ampoules et une aiguille qui bascule à chaque part. Tous les titres s’écrivent à la même taille et les pourcentages disparaissent, la taille des parts suit toujours les votes. À l’arrêt, la part gagnante s’allume et son titre s’affiche sous la roue juste avant l’affiche. Le tirage a maintenant un son, qu’un bouton sur la roue coupe.

### Fixed

- **Un film tiré sans affiche** : l’icône qui remplace l’affiche manquante est de nouveau centrée dans la fenêtre du film tiré.

## [1.65.3] - 2026-12-12

### Changed

- **Page profil moins large** : sur ordinateur, elle reprend la largeur qu’elle avait avant sa refonte, avec la même mise en page.

## [1.65.2] - 2026-12-12

### Changed

- **Pop-corn retouché** : le petit pot court maintenant sur la ligne du pied de page, en plus petit et toujours dans sa version de base. La musique est plus discrète, le hall d’entrée plus court, les bandes-annonces prennent leur temps et la salle reste un peu éclairée pendant le film.

## [1.65.1] - 2026-12-12

### Changed

- **La fenêtre du classement d’un groupe plus lisible** : tous les membres tiennent dans une seule liste, sans podium, avec leur barre et leur score. La stat se choisit dans une liste déroulante, comme sur la page, et son mode de calcul s’affiche à la demande.

## [1.65.0] - 2026-12-12

### Added

- **Pop-corn, la grande séance** : le film projeté change à chaque partie parmi huit genres (western, horreur, science-fiction, pirates, dinosaures, film noir, romance, aventure), des bandes-annonces et un générique redessinés, une musique 8 bits discrète à couper d’un bouton, de nouveaux obstacles, des spectateurs qui se lèvent à plusieurs, deux bonus rares (ticket VIP qui encaisse un choc, aimant à pop-corns) et un écran de fin qui détaille la partie. La difficulté monte plus loin, et la séance de la semaine laisse la place à un seul record, celui de tous les temps. En bas de chaque page, un petit pot court sur place : un clic lance la partie.

## [1.64.3] - 2026-12-12

### Changed

- **Toutes les envies communes d’un groupe sur une page** : « Tout voir » ouvre une page avec chaque film que plusieurs membres veulent voir, toujours à ajouter d’un geste à la liste du groupe.

### Fixed

- **Page d’un groupe plus lisible** : le lien « Mes groupes » reste lisible sur la bannière, toute la carte d’une soirée à venir réagit au survol, et la barre de défilement des listes déroulantes prend les couleurs de l’application.

## [1.64.2] - 2026-12-12

### Changed

- **La page profil revue** : le nom et le bouton Suivre se posent sur le bas de la bannière, les quatre chiffres clés (soirées, films proposés, films gagnants, semaines de suite) se rangent à droite, et chaque chiffre n’apparaît plus qu’une fois. Les statistiques gardent le rythme des soirées et les cinq genres préférés, la page s’élargit sur ordinateur, et un profil sans bannière prend une bande de sa couleur.

## [1.64.1] - 2026-12-12

### Changed

- **Le bilan de l’année dans le menu du compte** : votre bilan personnel ne s’affiche plus sur l’accueil. Il s’ouvre depuis le menu du compte, qu’une pastille signale tant que vous ne l’avez pas ouvert. Les cartes du bilan se partagent directement, sans bouton de téléchargement.

## [1.64.0] - 2026-12-12

### Added

- **Une inscription soignée et un compte prêt en quelques écrans** : la page Inscription se pose sur un mur d’affiches et ne demande plus qu’un e-mail et un mot de passe. Juste après l’inscription, par e-mail, passkey, Google ou GitHub, un parcours d’accueil vous guide écran par écran : nom et pseudo, photo, bannière, thème et échelle des notes, Letterboxd, notifications et installation de l’app. Chaque étape se passe, « Terminer plus tard » vous laisse le reprendre depuis l’accueil, et une inscription depuis une invitation vous demande seulement votre nom avant de vous ramener à la soirée.

## [1.63.0] - 2026-12-12

### Added

- **La page d’un groupe revue** : sur ordinateur, elle passe en deux colonnes, avec les membres, les chiffres, le bilan et le podium du classement sur le côté, sans onglets. L’historique montre toutes les soirées terminées, même sans film retenu, avec qui était là et les notes. Un nouveau bloc « Envies communes » réunit les films que plusieurs membres ont dans leur liste À voir publique, à ajouter d’un geste à la liste du groupe.

## [1.62.4] - 2026-12-12

### Changed

- **Cadres d’avatar partout** : le cadre choisi entoure aussi la photo dans l’en-tête, sur les films proposés, les notes et les participants d’une soirée, dans les notifications, la recherche, les invitations, les listes, les groupes et le classement Pop-corn.

## [1.62.3] - 2026-12-12

### Fixed

- **Les logos des plateformes redeviennent cliquables dans une soirée** : dans la liste des films, un appui sur un logo ouvre de nouveau la page où regarder le film.

## [1.62.2] - 2026-12-12

### Changed

- **Pop-corn plus soigné** : le pot ne laisse plus dépasser de grains sur les côtés, les points lumineux qui défilaient dans la salle ont disparu, la partie n’a plus de cadre de sélection quand on appuie sur Espace, et le son est activé par défaut.

## [1.62.1] - 2026-12-12

### Changed

- **Pop-corn dans le pied de page** : le mini-jeu se lance aussi depuis le lien Mini-jeu Pop-corn, en bas de chaque page.

## [1.62.0] - 2026-12-12

### Added

- **Le top 500 Letterboxd** : le classement officiel des 500 films les mieux notés sur Letterboxd a sa page, avec la date de sa dernière mise à jour, et s’enregistre dans Mes listes. Une fois enregistré, chaque film classé porte sa place sur ses cartes partout dans l’app, réglable depuis la liste, et sa fiche rappelle sa place dans le top.

## [1.61.0] - 2026-12-12

### Added

- **Des cadres d’avatar à débloquer** : neuf cadres se gagnent en jouant (record de semaines de suite, soirées suivies ou organisées, films proposés tirés au sort, films notés en soirée, record au Pop-corn) ou en soutenant Movie Picker sur Ko-fi. Choisissez le vôtre dans l’onglet Cadre de la fenêtre Avatar : tout le monde le voit, sur votre profil comme dans les soirées, avec une petite animation à l’ouverture.

### Changed

- **La frise du dossier technique** : les cadres d’avatar quittent ce qui vient ensuite.

## [1.60.0] - 2026-12-12

### Added

- **Prévenu quand un film arrive en streaming** : quand un film de la liste « À voir ensemble » d’un de vos groupes, ou de votre liste « À voir », arrive sur une plateforme d’abonnement en France, une notification le signale. Son bouton « Créer une soirée » ouvre une nouvelle soirée où le film sera proposé dès la création. Un réglage des notifications permet de couper ces alertes.

### Changed

- **La frise du dossier technique** : l’alerte d’arrivée en streaming quitte ce qui vient ensuite.

## [1.59.1] - 2026-12-11

### Changed

- **Des paramètres plus clairs** : sept rubriques (Profil, Apparence, Notifications, Contenu sensible, Connexion et sécurité, Letterboxd, Données et compte), et le profil se modifie dans le même gabarit. La couleur d’accent passe dans Apparence, Google et GitHub dans Connexion et sécurité, et la visibilité de votre liste À voir et de vos films vus se règle dans Profil.
- **Les notifications par groupe** : un interrupteur coupe ou rallume tout un groupe d’un geste, avec le nombre de notifications actives.
- **Les avertissements de contenu** : un bouton les masque ou les affiche tous d’un coup.
- **La frise du dossier technique** : les paramètres revus quittent ce qui vient ensuite.

## [1.59.0] - 2026-12-11

### Added

- **Trois cartes de plus dans le bilan d’un groupe** : les films qui ont mis tout le monde d’accord, le membre venu au plus de soirées et les genres préférés du groupe. Votre bilan personnel montre aussi vos genres préférés.

### Changed

- **La frise du dossier technique** : les trois cartes de plus au bilan quittent ce qui vient ensuite.

## [1.58.0] - 2026-12-11

### Added

- **Des personnages de cinéma comme avatar** : 96 portraits dessinés pour Movie Picker, rangés en douze univers (western, science-fiction, épouvante, film noir, années 80…), remplacent les robots et les emoji dans le choix d’avatar. Votre photo reste possible, et un robot ou un emoji déjà choisi reste affiché.

### Changed

- **La frise du dossier technique** : les avatars de personnages quittent ce qui vient ensuite.

## [1.57.0] - 2026-12-11

### Added

- **La pioche suit vos filtres** : dans la fenêtre « Proposer un film », la pioche ne tire plus que parmi les films que les filtres laissent affichés (genre, époque, durée, note, streaming), dans la liste choisie. « À voir ensemble » et « Ma liste » deviennent deux onglets, et le filtre « En streaming » trie aussi la liste du groupe.

### Changed

- **La frise du dossier technique** : une alerte d’arrivée en streaming, le top 500 Letterboxd, l’ouverture d’un film sur sa plateforme, trois cartes de plus au bilan, des cadres d’avatar, davantage à faire sans compte et une inscription repensée rejoignent ce qui vient ensuite, et la page d’ajout de film reprise en sort.

## [1.56.1] - 2026-12-11

### Changed

- **La frise du dossier technique** : une page d’ajout de film revue, avec une pioche qui ne tire que parmi les films filtrés, rejoint ce qui vient ensuite.
- **Le jeu caché sur téléphone** : une touche sous l’écran laisse voir les obstacles qui arrivent, et le jeu reste fluide sur les iPhone plus anciens.

## [1.56.0] - 2026-12-10

### Added

- **Votre bilan de l’année** : vos films de l’année, votre meilleure et votre pire note, le film où vous étiez à contre-courant et avec qui vous avez vu le plus de soirées, à partager en story. Une notification l’annonce en décembre.

### Changed

- **La frise du dossier technique** : le bilan personnel quitte ce qui vient ensuite.

## [1.55.0] - 2026-12-10

### Added

- **Le jeu caché prend de l’ampleur** : la séance avance jusqu’au générique et devient bien plus difficile, des grains dorés se ramassent en série, une séance de la semaine propose le même parcours à tout le monde, des pots se débloquent et, avec un compte, vos records se comparent à ceux de vos amis.

## [1.54.1] - 2026-12-10

### Changed

- **Le dossier technique dit ce que son auteur referait autrement** : quatre leçons du projet, de la migration du serveur à l’application mobile gelée, et l’usage réel du service en ouverture. La page « Comment ça marche » se termine par le nom de son auteur et un lien vers ce dossier.

## [1.54.0] - 2026-12-10

### Added

- **La note Letterboxd sur la fiche d’un film** : sa moyenne et son nombre de notes s’affichent à côté de la note TMDB, dans votre échelle de notation, avec un lien vers la page du film sur Letterboxd.
- **Notes Letterboxd dans une soirée** : l’hôte choisit, dans les règles de la soirée, la note affichée sur les films proposés, TMDB ou Letterboxd ; le tri par note et le film tiré suivent ce choix.

## [1.53.1] - 2026-12-10

### Changed

- **Le dossier technique répond plus vite sur téléphone** : la page ne prépare plus d’un coup les sections qui ne sont pas encore à l’écran.
- **L’accueil affiche son accroche dès le démarrage**, sous le titre, au lieu d’attendre le reste de la page.

## [1.53.0] - 2026-12-09

### Added

- **Deux cartes de plus dans le bilan de l’année** : le mois où le groupe s’est le plus retrouvé, et le voyage dans le temps, du film le plus ancien au plus récent.

### Changed

- **Des cartes du bilan de l’année refaites** : l’affiche en grand en haut de chaque carte, des textes alignés et plus lisibles une fois partagés en story.
- **La frise du dossier technique** : les nouveaux visuels du bilan quittent ce qui vient ensuite.

## [1.52.0] - 2026-12-09

### Added

- **Un âge maximal pour la soirée** : l’hôte choisit jusqu’où vont les films de la soirée (-16, -12, -10 ou tous publics), d’après la classification française ou, à défaut, son équivalent étranger. Un film classé au-dessus ne peut plus être proposé, et celui déjà proposé sort du tirage. Ce réglage remplace « Masquer les films 18+ », dont les soirées passent à -16.

## [1.51.2] - 2026-12-08

### Changed

- **Un premier chargement plus léger** : les textes du dossier technique ne se téléchargent plus qu’en ouvrant sa page.

## [1.51.1] - 2026-12-07

### Changed

- **Une soirée s’ouvre plus vite** : ses films se chargent en même temps que la page, et un vote ne recharge plus que la soirée.
- **Les affiches restent en mémoire** : déjà vues, elles s’affichent sans repasser par le serveur, et les avertissements de contenu d’un film déjà consulté aussi.
- **Les pages publiques s’affichent plus tôt** : la page des films, le dossier technique et les pages légales n’attendent plus une feuille de style qu’elles contiennent déjà.

### Fixed

- **Plus d’écran blanc à l’ouverture d’une soirée dans l’app installée** : si le serveur tarde à répondre, l’app s’affiche au bout de deux secondes au lieu d’attendre.

## [1.51.0] - 2026-12-07

### Added

- **Un jeu caché** : insistez un peu sur le logo.

### Changed

- **La frise du dossier technique** : les avatars de personnages de films rejoignent ce qui vient ensuite.

## [1.50.1] - 2026-12-01

### Fixed

- **Fini les déconnexions à répétition sur iPhone** : Safari effaçait votre session au bout de sept jours, même si vous ouvriez Movie Picker tous les jours. Elle se prolonge maintenant à chaque journée d’utilisation.

## [1.50.0] - 2026-12-01

### Added

- **La barre du haut se range pendant le défilement** : sur téléphone, elle glisse hors de l’écran quand vous descendez dans une page et revient dès que vous remontez, pour laisser plus de place au contenu.

### Changed

- **La frise du dossier technique** : la refonte des visuels du bilan de l’année rejoint ce qui vient ensuite.

## [1.49.0] - 2026-12-01

### Added

- **Thème imposé : acteur ou réalisateur** : l’hôte peut aussi imposer une personne, en plus des genres et de la période. Tous ses films comptent, qu’elle y joue ou les réalise, et le panneau indique combien passent le thème. Dans « Proposer un film », sa filmographie s’affiche sans rien taper.

## [1.48.1] - 2026-11-30

### Fixed

- **Référencement Google** : les pages des profils (films vus, propositions, watchlist, listes) annoncent leur adresse de référence dès le chargement, et les pages privées ou techniques, comme l’état du service, demandent à ne pas être indexées. Google ne les classe plus en « page en double ».
- **Thème imposé quand le catalogue ne répond pas** : si TMDB ne répond pas au moment de proposer un film dans une soirée à thème, la proposition est refusée avec un message qui invite à réessayer, au lieu de laisser entrer un film que le thème n’aurait pas admis.
- **Proposer un film dans une soirée nombreuse** : la recherche des participants qui ont déjà vu le film se fait pour tous en même temps, la proposition répond plus vite.

## [1.48.0] - 2026-11-30

### Added

- **Le bilan de l’année de chaque groupe, en story** : dès le 1er décembre, chaque groupe a son bilan en sept cartes : films vus ensemble, meilleure et pire note, qui a fait gagner le plus de films, le film qui a le plus divisé et l’année en bref. Chaque carte se partage en image de story, et le bilan des soirées du groupe par un lien que n’importe quel membre peut couper. Il s’ouvre depuis la page du groupe et se met à jour jusqu’au 31 décembre.

## [1.47.0] - 2026-11-30

### Added

- **Trigger warnings sur les fiches films** : la fiche d’un film ou d’une série signale désormais la violence sexuelle, la mort d’un animal, les lumières clignotantes, le suicide, l’automutilation, la maltraitance d’enfant, la violence conjugale et le vomissement, d’après les votes de la communauté DoesTheDogDie. Ils apparaissent aussi sur le film tiré au sort, dans la roue et en haut de la soirée. Chaque type se masque dans Paramètres, Préférences.

### Changed

- **La frise du dossier technique** : les trigger warnings quittent ce qui vient ensuite.

## [1.46.0] - 2026-11-30

### Added

- **Thème imposé par l’hôte** : dans les règles de la soirée, l’hôte peut imposer jusqu’à trois genres et une période, une décennie ou des années au choix. Le thème s’affiche en bannière sur la page de la soirée, et la recherche de « Proposer un film » s’y limite d’office. Un film hors thème est refusé, et un film déjà proposé qui n’y entre plus passe « Hors thème », hors du tirage.

### Changed

- **Recherche par filtres** : sans rien taper, plusieurs genres cochés montrent les films de l’un ou l’autre genre, comme la recherche par titre, et non plus seulement ceux qui les ont tous.

## [1.45.0] - 2026-11-29

### Added

- **Les films que vous avez déjà vus sont marqués « Déjà vu » d’office en soirée** : quand un film est proposé, ou quand vous rejoignez une soirée, chaque film qui figure dans vos films vus est marqué « Déjà vu » pour vous, avec un point bleu sur l’œil. Seulement si votre profil et vos films vus sont publics, et seulement avant le tirage. La marque se retire comme une autre.

## [1.44.1] - 2026-11-29

### Fixed

- **Connexion par passkey depuis le champ e-mail** : après plus de cinq minutes sur la page de connexion, choisir sa passkey dans les suggestions du navigateur échouait une première fois. La proposition se renouvelle maintenant toute seule.
- **Réactions sur les films** : quand une réaction ne s’enregistrait pas pendant que la soirée se mettait à jour, une réaction fantôme pouvait s’afficher jusqu’au rechargement. Elle ne s’affiche plus.
- **Ponctuation française** : un point d’interrogation, un deux-points ou un guillemet ne se retrouve plus seul en début de ligne, dans toute l’interface comme dans le journal des versions.

### Changed

- **La frise du dossier technique annonce deux nouveautés de soirée** : le déjà vu automatique et le thème imposé par l’hôte rejoignent ce qui vient ensuite.

## [1.44.0] - 2026-11-29

### Added

- **Réagir aux films d’une soirée** : en plus des votes, chacun pose un ou plusieurs emojis sur un film (❤️ 🔥 😂 😱 😴 🤔). Les réactions s’affichent sur la carte avec leur compteur, un survol ou un appui long montre qui a réagi, et elles ne changent ni le score ni le tirage. Elles restent ouvertes jusqu’à la fin de la soirée.

## [1.43.0] - 2026-11-29

### Added

- **Avertissements de contenu sur les films** : des badges 18+, Violence et Horreur s’affichent sur la fiche d’un film, dans son aperçu quand on le propose et sur sa carte en soirée. L’hôte peut aussi « Masquer les films 18+ » pour une soirée en famille : ces films ne peuvent plus être proposés, et ceux déjà proposés passent hors tirage tant que l’option reste active.

## [1.42.0] - 2026-11-29

### Added

- **Une liste « À voir ensemble » pour chaque groupe** : sur la page d’un groupe, tous les membres y ajoutent les films et séries qu’ils veulent voir ensemble, aussi depuis « Ajouter à une liste » sur la fiche d’un film. Dans une soirée du groupe, « Proposer un film » montre d’abord cette liste et peut y piocher un film au hasard. Un film gagnant d’une soirée du groupe quitte la liste tout seul.

### Changed

- **L’onglet « Films » de la page d’un groupe devient « Films vus »**, pour le distinguer de la liste à voir.

## [1.41.1] - 2026-11-29

### Changed

- **Le journal des versions prend plus de largeur sur ordinateur** et commence directement par les versions.

## [1.41.0] - 2026-11-29

### Added

- **Trouver une date avec son groupe** : sur la page d’un groupe, « Proposer des dates » soumet de 2 à 6 créneaux à tous les membres, prévenus dans leurs notifications. Chacun répond libre, peut-être ou pas libre, le créneau qui réunit le plus de monde est signalé, et celui qui a lancé le sondage retient un créneau pour en faire une soirée du groupe.

## [1.40.0] - 2026-11-29

### Added

- **Le journal des versions se lit mois par mois** : chaque nouveauté a sa carte, chaque correctif tient sur une ligne qui dit ce qu’il corrige, et les longues versions s’ouvrent à la demande. Un filtre garde les nouveautés, les changements, les corrections ou la sécurité, un repère signale ce qui est sorti depuis votre dernière visite, et sur ordinateur un sommaire mène à chaque mois.

### Changed

- **La frise du dossier technique suit la roadmap** : le journal des versions, livré, quitte ce qui vient ensuite.

## [1.39.0] - 2026-11-29

### Added

- **Passkeys** : connectez-vous avec l’empreinte, le visage ou le code de votre appareil, sans mot de passe. Après une connexion par e-mail, Movie Picker propose d’en créer une ; vous les retrouvez dans Réglages, Compte et sécurité, où vous pouvez les renommer ou les supprimer. Le champ e-mail de la page de connexion propose directement votre passkey, et vous pouvez même créer votre compte sans aucun mot de passe.

## [1.38.0] - 2026-11-29

### Added

- **Une fenêtre pour tout chercher et tout faire au clavier** : Ctrl+K (⌘K sur Mac), la touche / ou la loupe ouvrent une seule fenêtre qui cherche films, soirées, listes et membres, change le thème, la couleur ou la langue, mène aux pages du site et rouvre vos pages récentes. Dans une soirée, elle propose aussi d’ajouter un film, d’inviter, de copier le lien ou de lancer la roue, et la touche ? affiche tous les raccourcis.

### Changed

- **Le dossier technique annonce trois pages revues** : la frise de ce qui vient ensuite ajoute le journal des versions, la page d’un groupe et les paramètres.
- **Plus de cercle de couleur autour des avatars** : la couleur choisie dans vos préférences teinte toujours votre profil, mais n’entoure plus votre avatar, ni en soirée ni sur le profil.

### Fixed

- **La note d’un film en soirée est mieux posée** : le guillemet est centré sur la ligne de texte au lieu de pendre sous elle, et la note s’aligne sur le nom de celui qui a proposé le film.

## [1.37.0] - 2026-11-27

### Added

- **Vos appareils connectés, déconnectables un par un** : Compte et sécurité liste chaque appareil connecté à votre compte, avec son navigateur, son système et sa dernière activité. Vous pouvez en déconnecter un, ou tous sauf celui-ci, et l’export de vos données les inclut.

## [1.36.0] - 2026-11-27

### Added

- **Double authentification** : dans Réglages, Compte et sécurité, vous pouvez demander un code à six chiffres, généré par une application d’authentification, à chaque nouvelle connexion, avec mot de passe comme avec Google ou GitHub. Dix codes de secours, à usage unique, prennent le relais sans téléphone.

## [1.35.0] - 2026-11-27

### Added

- **Un e-mail vous prévient d’une connexion depuis un nouvel appareil** : quand votre compte s’ouvre sur un navigateur que Movie Picker ne connaît pas encore, vous recevez le nom de l’appareil, l’heure et la méthode de connexion, avec un lien pour réinitialiser votre mot de passe si ce n’était pas vous.

## [1.34.0] - 2026-11-27

### Added

- **Une page dit si Movie Picker fonctionne** : la page État du service, dans le pied de page, vérifie en direct toutes les 30 secondes que le site, l’API et la base de données répondent, et l’écran d’erreur y renvoie.

### Changed

- **Le dossier technique montre ce qui vient ensuite** : la frise liste, dans l’ordre, les prochaines améliorations prévues, jusqu’au bilan de l’année.

## [1.33.6] - 2026-11-27

### Fixed

- **Les sélections de films par thème et par plateforme ne tombent plus en erreur** : quand plusieurs sélections se mettent à jour en même temps, l’API étale ses appels à TMDB au lieu de se faire refuser, et réessaie une fois après un refus.

## [1.33.5] - 2026-11-26

### Changed

- **La page Paramètres s’affiche plus vite sans compte** : un visiteur ne télécharge plus les sections réservées aux membres (profil, sécurité, intégrations), et la page n’attend plus de vérifier une session qui n’existe pas.

## [1.33.4] - 2026-11-26

### Fixed

- **Une page qui charge encore ne se présente plus à Google comme une copie de l’accueil** : tant qu’un profil, une liste ou une watchlist n’a pas reçu ses données, la page déclare sa propre adresse comme adresse de référence, et plus celle de l’accueil.

## [1.33.3] - 2026-11-26

### Security

- **Se connecter avec Google ou GitHub ne retire plus le mot de passe d’un compte ancien** : un compte ouvert avant la confirmation des adresses e-mail, ou qui avait détaché cette identité, reste tel quel et demande une liaison depuis Compte et sécurité, comme avant la 1.33.0.

### Fixed

- **Le badge de soutien Ko-fi revient aux comptes Google et GitHub** : leur adresse, déjà vérifiée par le fournisseur à l’inscription, compte maintenant comme confirmée.
- **Les pages d’un profil et les listes publiques réapparaissent dans Google** : depuis le 24 novembre, le moteur ne pouvait plus lire les films d’une watchlist, d’une liste ou des propositions d’un membre, et voyait une page vide sans adresse de référence.
- **Les plateformes de streaming de toute la watchlist** : sur une grande watchlist, les titres les plus anciens restaient sans plateforme et sortaient du filtre par service.
- **La fenêtre de note ne se rouvre plus** quand vous revenez sur une soirée terminée après l’avoir fermée sans noter.
- **Vos propositions anonymes restent dans Mes propositions** : elles n’y apparaissaient plus, alors qu’elles ne sont cachées qu’aux autres.
- **Les choix Letterboxd en attente ne disparaissent plus** quand une seule de vos listes se synchronise, et chaque liste se resynchronise à son rythme même si l’autre échoue.
- **Une soirée récurrente ne s’arrête plus** parce que son heure a été enregistrée avec une espace en trop.
- **Accessibilité** : dans la fenêtre Participants, « Laisser revenir » et « Retirer » gardent le focus et annoncent leur résultat ; le renvoi du courriel de confirmation et le nouvel essai de confirmation d’adresse sont annoncés sans relire toute la page.
- **L’affiche de la fenêtre de note est nette** sur les écrans haute densité.

## [1.33.2] - 2026-11-26

### Removed

- **Les captures d’écran jointes aux anciennes suggestions** ne sont plus publiées sur GitHub : la branche du dépôt qui les gardait est supprimée, et le dossier technique ne la mentionne plus.

## [1.33.1] - 2026-11-26

### Security

- **Un lien partagé ne peut plus être rendu indisponible par une seule personne** : une soirée, un récap, une fiche de film ou un profil ouverts par movie-picker.fr comptent maintenant les visites de chaque visiteur à part, comme les appels directs, au lieu de partager un seul quota entre tous ceux qui ouvrent le même lien.

## [1.33.0] - 2026-11-26

### Added

- **Signaler une photo** : sur le profil d’un autre membre, « Plus d’actions » à côté du partage signale sa photo de profil ou sa bannière à l’équipe de Movie Picker, qui peut la retirer.
- **Laisser revenir une personne retirée** : la fenêtre Participants montre à l’hôte et aux co-hôtes les personnes retirées de la soirée, avec un bouton « Laisser revenir » qui leur rouvre le lien de la soirée.
- **Confirmez votre adresse e-mail** : après une inscription par mot de passe, un courriel vous envoie un lien de confirmation. Votre compte marche tout de suite, et Compte et sécurité vous le rappelle discrètement, avec un bouton pour renvoyer le courriel.

### Changed

- **Les commandes d’hôte ne s’ouvrent plus par un ancien lien d’hôte** : seuls le compte qui a créé la soirée et ses co-hôtes peuvent la gérer.
- **Les schémas du dossier technique se lisent de haut en bas sur téléphone** : les cinq flots les plus larges ne défilent plus de côté sous 768 px.
- **La fiche d’un film arrive plus vite** : son contenu et son affiche se chargent dès l’ouverture de l’application, en même temps que la page.
- **Le dossier technique répond plus vite à son ouverture**, surtout sur téléphone.
- **Au plus 50 participants et 15 films par personne** : les règles d’une soirée et de ses modèles s’arrêtent à ces plafonds, et une soirée réglée au-delà garde 50 places.
- **Quand le temps réel ne répond pas**, une soirée se met à jour toutes les 15 secondes au lieu de 3,5, et se recharge toujours dès qu’il revient.
- **Mes soirées, la fenêtre pour proposer un film et les pages de groupe** ne chargent plus tous les films, participants et soirées passées pour leurs aperçus et leurs chiffres : elles restent rapides quand une soirée compte des centaines de films ou qu’un groupe se réunit depuis des années.

### Removed

- **Les captures d’écran des suggestions** : « Proposer une idée » n’envoie plus que le texte, et plus aucune image n’est publiée sur GitHub.

### Fixed

- **Le flou derrière la barre du haut, les barres d’une soirée et les fenêtres** est de retour dans Chrome, Edge et Firefox : il ne s’affichait plus que dans Safari.
- **Les titres et résumés des films suivent la langue de l’interface** : en anglais, la recherche, l’accueil, les sagas, la fiche d’un film et la liste des films d’une soirée affichent les titres TMDB en anglais.
- **Après un changement de photo de profil ou de bannière**, l’ancienne image reste affichée quelques minutes là où elle était encore à l’écran (participants d’une soirée, vos listes), au lieu de laisser place aux initiales jusqu’au prochain rechargement.
- **Une soirée de groupe dont l’hôte vous a retiré** ne vous est plus proposée, ni dans Mes soirées, ni sur la page du groupe, ni par une annonce.
- **Juste après une mise à jour du site**, une invitation, un récap, une fiche de film ou un profil partagés ne restent plus bloqués sur l’écran qui demande de recharger la page.
- **Au-delà de 1 000 films vus**, la page Films vus et celle d’un profil les affichent tous, et la recherche trouve aussi les plus anciens.
- **Les plateformes et la note TMDB de Ma liste** s’affichent pour tous les films, au-delà des 500 ajoutés le plus récemment.
- **Les favoris et les films de Ma liste** prennent le titre et l’année de TMDB, comme les listes, et un favori sans affiche reçoit celle de TMDB.
- **L’export de vos données liste les titres que vous avez ajoutés aux listes d’autres membres**, même celles que vous avez quittées ; à la suppression de votre compte, ces titres restent dans leurs listes, sans votre nom.
- **Une soirée dure le temps de son film** : quand le film tiré dépasse deux heures, la soirée reste en cours jusqu’à la fin du film, et l’invitation à le noter n’arrive plus en plein milieu.
- **L’invitation à noter ne revient plus sur chaque appareil** : une fois proposée, la feuille de note ne s’ouvre plus d’elle-même sur votre téléphone puis sur votre ordinateur.
- **Un film tiré tard reçoit aussi son rappel** : même tiré plusieurs jours après la date de la soirée, il donne lieu au rappel pour le noter, et rappel comme feuille de note partent de la même fin de soirée, pendant sept jours.
- **Une adresse qui n’existe pas répond enfin « introuvable » aux moteurs de recherche** : le visiteur voit toujours la page introuvable, mais elle n’est plus présentée comme une page valide.

### Security

- **Une photo de profil ou une bannière perd ses métadonnées** (position GPS comprise) avant d’être enregistrée, même envoyée en dehors de l’application.
- **Dans une soirée à propositions anonymes, plus rien ne date un film** : son heure d’ajout n’apparaît plus nulle part, et le tri « Ajout » y devient un ordre mélangé qui ne suit pas l’ordre des propositions.
- **Une adresse prise par quelqu’un d’autre se récupère avec Google ou GitHub** : si un compte à mot de passe jamais confirmé utilise votre adresse, vous connecter avec Google ou GitHub (même adresse, vérifiée par le fournisseur) vous rend le compte et en déconnecte l’autre personne.
- **Le badge Ko-fi** ne va plus qu’à un compte dont l’adresse est confirmée.

## [1.32.1] - 2026-11-25

### Changed

- **Des affiches plus légères** : les vignettes de Mes soirées, des groupes et de la feuille de note, comme les fonds flous derrière elles, se chargent à leur taille d’affichage au lieu de la grande image.
- **La fenêtre Membres d’une liste ou d’un groupe** présente chaque personne comme les fenêtres Participants et Abonnés : avatar plus grand, nom en gras et un filet entre deux lignes.
- **L’export de vos données** écrit le thème, la couleur, l’échelle de note et le type de notification en minuscules, comme le reste de l’application.

### Fixed

- **Une synchronisation Letterboxd qui n’échoue que sur vos films vus** ne relit plus votre liste « À voir » à la relance suivante.
- **Proposer une idée ou signaler un bug** n’échoue plus quand le serveur est très sollicité.

## [1.32.0] - 2026-11-25

### Added

- **Des propositions anonymes** : une règle de la soirée, à choisir avant la première proposition, cache pour de bon qui a proposé chaque film, hôte compris ; seul le proposant voit son nom sur ses films, et ces films ne comptent plus dans les chiffres des profils et des groupes.
- **Des co-hôtes** : l’hôte nomme un ou plusieurs participants co-hôtes depuis la liste des participants ; ils lancent la roue, règlent la soirée, invitent et retirent des participants comme lui, sans pouvoir la supprimer.

## [1.31.3] - 2026-11-25

### Changed

- **Un en-tête de soirée plus court sur téléphone** : le compte à rebours suit la date, et le nombre de films suit les participants, ce qui fait gagner une ligne.
- **La bannière descend plus bas** : sur un profil, l’image se fond derrière le pseudo, et dans un groupe derrière son nom.
- **Modifier et partager votre profil à côté de votre pseudo** : un crayon et l’icône de partage s’alignent à droite du nom, et « Suivre » ou « Ajouter une bannière » restent en dessous sur téléphone. Le bouton qui change la bannière montre désormais une image, pour ne plus le confondre avec le crayon du profil.

## [1.31.2] - 2026-11-25

### Fixed

- **Un import Letterboxd va jusqu’au bout même si vous changez d’onglet** : une mise à jour de Movie Picker attend la fin de l’import au lieu de recharger la page en plein milieu.

## [1.31.1] - 2026-11-25

### Fixed

- **Une fiche de film sans mot pour convaincre** n’a plus d’espace vide entre « Proposé par, Score, Déjà vu » et ses boutons.

## [1.31.0] - 2026-11-25

### Added

- **Une image à partager avec le QR code** : depuis la fenêtre de partage, « Enregistrer le QR » donne une image avec le nom de la soirée, sa date et un QR code aux couleurs de Movie Picker, qu’on agrandit d’un clic pour le faire scanner.

### Changed

- **Nouvelle soirée et Paramètres de la soirée ne font plus qu’une fenêtre** : sur ordinateur, la soirée à gauche et les règles à droite, sans défiler ; sur téléphone, les règles s’ouvrent à part. Le jour et l’heure se choisissent dans un seul champ, avec un calendrier et la liste des heures, et « Autre » ouvre toutes les ambiances et le choix d’un emoji.
- **Partager tient sur une page** : le QR code, le lien et les amis à inviter sont réunis sans onglets, et la story du recap s’ouvre depuis un bouton.
- **Les participants en liste** : une ligne par personne, avec qui est en ligne et qui propose un film ; l’hôte retire quelqu’un depuis sa ligne, et « Copier le lien », « Inviter » ou « Quitter » sont au pied de la fenêtre.
- **Abonnés et abonnements** : la loupe en haut de la fenêtre cherche d’abord dans vos listes puis sur tout Movie Picker, et « Suivi » propose « Ne plus suivre ».
- **Des fenêtres qui se ressemblent** : même en-tête, une croix plus facile à toucher, et une hauteur qui ne saute plus quand on change d’onglet.
- **Mes soirées** n’affiche plus de chiffre à côté de « À venir » et « Historique ».

### Fixed

- **Quand le partage du téléphone échoue**, le bouton propose de copier le lien et la copie marche dès l’appui suivant, sur iPhone compris : avant, rien ne se passait.

## [1.30.4] - 2026-11-24

### Changed

- **Une liste de films plus lisible dans une soirée** : les plateformes s’affichent en logos, une seule fois chacune, avec un « +N » qui ouvre la liste complète ; le tri par titre ou par ordre d’ajout passe par un seul menu « Film », le bouton « Déjà vu » devient un œil et le mot pour convaincre tient sur une ligne. La vue en cartes devient une fiche de taille fixe (affiche, infos, proposeur, score, qui l’a vu, votes) et c’est la seule vue sur téléphone.

## [1.30.3] - 2026-11-24

### Fixed

- **La synchronisation Letterboxd retrouve vos films vus**, y compris les films anciens que vous venez de marquer comme vus : toutes les pages de votre profil sont lues, une page que Letterboxd refuse n’arrête plus la lecture des suivantes, et les films jamais proposés passent avant ceux qui attendent déjà votre choix.
- **Le direct d’une soirée ne se coupe plus** quand vous passez d’un onglet ou d’une application à l’autre plusieurs fois de suite.

## [1.30.2] - 2026-11-24

### Changed

- **Dans un groupe, toute la carte d’une soirée mène à la soirée**, y compris celles que vous n’avez pas encore rejointes, et le nom d’un membre, dans la liste des membres comme au classement, ouvre son profil.

### Fixed

- **« Explorer » revient dans la barre du haut** quand vous n’êtes pas connecté, à la place de « Comment ça marche ».

## [1.30.1] - 2026-11-24

### Fixed

- **Un profil s’ouvre plus vite** : ses films arrivent une fois le profil reçu, toujours sans faire bouger la page, et un profil qui n’a encore rien à montrer n’est plus proposé aux moteurs de recherche.
- **Rejoindre une soirée depuis un lien** ne vous ramène plus sur la soirée si vous êtes parti ailleurs entre-temps. Un participant retiré n’est plus réinscrit en se reconnectant, et s’il tente de voter, l’encart qui explique pourquoi s’affiche. Après avoir rejoint, le clavier et le lecteur d’écran arrivent sur les films proposés.
- **Les réglages d’une soirée prévue très loin s’enregistrent à nouveau** : la limite de deux ans ne s’applique qu’à une date que vous changez. Un brouillon de soirée repris ne repart plus sur une date passée ni dans le groupe d’une autre ouverture.
- **Des affiches nettes sur les écrans haute densité**, et la grande image d’un film ne télécharge plus son fichier original, souvent très lourd.
- **L’application en anglais se lance hors ligne** après une mise à jour, et le logo des e-mails s’affiche aussi dans les messageries qui chargent les images directement.
- **La page « Dossier technique » garde toutes ses sections** pendant son chargement, et le retour sur l’accueil retrouve votre position.
- **Les bandeaux du haut de l’écran ne se recouvrent plus**, le pied de page propose de créer un compte en ramenant à la page d’origine, et une notification d’un type nouveau affiche un texte au lieu d’une ligne vide.
- **Un nom fait uniquement de caractères invisibles est refusé**, même avec des caractères rares.

## [1.30.0] - 2026-11-23

### Added

- **Une invitation qui mène jusqu’à la soirée** : la carte « Rejoindre la soirée » dit qui vous invite et comment se déroule la soirée, et l’invité qui crée son compte ou se connecte depuis le lien est inscrit à la soirée sans recliquer sur « Rejoindre », avec un message qui le confirme.
- **Un accueil après l’inscription** : l’accueil vous souhaite la bienvenue, donne votre pseudo et propose de créer votre première soirée.
- **« Invitez vos amis »** : tant que vous êtes seul sur votre soirée, un encart donne son lien à copier ou à partager.
- **Tout le monde voit la roue tourner** : les invités assistent au tirage en direct, et un tirage selon les votes affiche les chances de chaque film.
- **Un hôte qui supprime son compte passe la main** : le participant le plus ancien devient l’hôte et en est prévenu.
- **Un participant retiré par l’hôte est prévenu**, et seule une nouvelle invitation de l’hôte lui permet de revenir.
- **Une session expirée est annoncée**, avec un lien pour se reconnecter qui ramène à la même page ; le nom et la bio en cours de modification sont gardés.
- **Des aperçus de liens qui disent de quoi il s’agit** : un profil partagé dans une messagerie montre le nom, la bio et la bannière du membre, une invitation à un groupe ou à une liste s’affiche comme une invitation, et l’aperçu d’une soirée dit qui invite.
- **Le site en anglais est proposé** à un navigateur qui n’est pas réglé en français, et le site publie un `security.txt` pour signaler une faille et un `llms.txt` qui le décrit aux assistants IA.
- **Un bouton pour afficher le mot de passe** pendant la saisie, et un lien de réinitialisation déjà utilisé ou expiré est signalé dès l’ouverture de la page.

### Changed

- **« Créer un compte » passe en premier** partout où un visiteur arrive sans compte (soirée, liste, groupe, Suivre, Enregistrer, pages réservées), avec « J’ai déjà un compte » juste à côté. La connexion et l’inscription ouvertes depuis une soirée y ramènent, et Google et GitHub passent avant le formulaire d’inscription.
- **L’inscription demande un « Nom affiché »** et dit que le profil est public par défaut, avec le lien vers la politique de confidentialité.
- **Un visiteur ne voit plus « Mes soirées » ni « Mes listes »**, son pied de page lui propose de créer un compte, et « Créer » de la barre mobile mène au même endroit que « Créer une soirée » de l’accueil.
- **Le bandeau des cookies est plus court sur téléphone**, avec « Tout refuser » et « Tout accepter » côte à côte.
- **La recherche de films a son propre champ**, qui relance la recherche, et affiche le titre et l’année sous chaque affiche.
- **La fiche d’un film parle aux visiteurs** : « Proposer ce film à une soirée » et une phrase sur ce qu’est une soirée Movie Picker.
- **La soirée après le tirage** : « Proposer un film » devient une simple icône, une soirée terminée propose d’abord « Organisez la vôtre » à qui n’y était pas, la fenêtre « Règles » n’affiche plus « Partir de » quand seuls les réglages par défaut existent, et la colonne des titres de la vue tableau s’appelle « Titre ».
- **Les dates d’une soirée** : au plus deux ans à l’avance, « heure de Paris » précisé quand votre appareil est réglé sur un autre fuseau, et le brouillon d’une nouvelle soirée survit à une actualisation.
- **Avec un seul film en lice, la roue donne le résultat tout de suite**, et l’hôte n’est plus notifié du tirage qu’il vient de faire.
- **Des pages plus rapides** : chaque affiche est téléchargée à la taille où elle est vue, la première rangée d’un catalogue ou d’une liste passe en priorité, l’accueil charge ses rangées du bas à l’approche, et l’application se prépare au hors-ligne une fois la page affichée.
- **Le dossier technique va à l’essentiel** : un encart « En une minute », l’auteur et le code source en haut, des chiffres exacts, et des schémas lisibles sur téléphone et atteignables au clavier.
- **Le journal des versions montre les cinq dernières versions** et replie les précédentes.
- **L’application installée s’ouvre sur l’accueil** et n’est plus bloquée en portrait.
- **Les mentions légales et la politique de confidentialité sont complètes** : hébergeurs, directeur de la publication, responsable du traitement, bases légales, prestataires et transferts hors de l’Union européenne, recours auprès de la CNIL, et durée réelle de conservation des sauvegardes.
- **L’e-mail de réinitialisation du mot de passe** porte le logo et les couleurs de Movie Picker.
- **Le lien GitHub du pied de page mène au code source**, et l’avertissement avant la suppression du compte cite les listes, les groupes, la liste À voir et les films vus.

### Fixed

- **La recherche de films trouve « Rocky », « Amélie », « Léon » ou « Matilda » en tête**, au lieu de la filmographie d’un acteur qui porte ce prénom, aussi dans « Proposer un film » ; « dune » ne remonte plus les titres qui contiennent « d’une », et une recherche sans résultat ne parle plus d’une « sélection ».
- **Une faute de frappe sur l’année ne termine plus une soirée** : une date qui la terminerait est refusée et le champ le signale, une soirée ne peut plus être créée déjà terminée, et une année impossible n’affiche plus « Enregistré ».
- **Le titre d’un film proposé est toujours celui de TMDB**, jusque dans les notifications, et un nom ou un titre ne peut plus retourner le texte de l’application ni être fait de caractères invisibles.
- **Un vote s’affiche tout de suite**, même sur un réseau lent ; un second appui pendant l’envoi ne l’annule plus, un échec remet le vote d’avant, et voter sans avoir rejoint la soirée affiche un message à chaque fois.
- **Après le tirage, le focus va sur le résultat**, et le second onglet de l’hôte n’affiche plus « Modifié entre-temps » au-dessus d’un gagnant déjà tiré.
- **« Retour » sur une soirée ou un récap ouvert depuis un lien ne fait plus quitter le site**, et une soirée, un récap ou un profil introuvable s’affiche comme la page 404.
- **La fiche d’un film ou d’une série et le profil ne sautent plus pendant leur chargement** sur téléphone, et l’image de fond d’une fiche reste nette sur un grand écran.
- **Le profil** : nom et pseudo lisibles sur une bannière en thème clair, un message quand il est vide, et « d’AD » élidé dans les titres.
- **Les formulaires de compte affichent leurs propres messages**, une adresse e-mail sans domaine complet est refusée, « Trop de requêtes » dit dans combien de temps réessayer, et le retour après connexion garde la position dans la page.
- **Les textes** : vouvoiement partout, apostrophes typographiques, accords (« 1 film sur 20 », « 1 résultat ») et élisions (« Voir le profil d’Alice »).
- **Chaque page a son propre titre et sa propre description** dans un partage ou un moteur de recherche, et les pages réservées ont leur titre d’onglet.
- **La bande-annonce se ferme par un bouton placé après le lecteur**, et la distribution d’un film se fait défiler au clavier.
- **Les textes longs sans espace passent à la ligne** au lieu de déborder.
- **Le suivi des erreurs n’envoie plus rien avant votre choix sur les cookies.**
- **Un message confirme la suppression du compte.**

## [1.29.1] - 2026-11-23

### Fixed

- **La recherche de la barre de navigation reste à jour et se referme mieux** : une liste, un groupe ou une soirée que vous venez de changer apparaît tel quel à la recherche suivante, « Rien ne correspond » ne s’affiche plus sous des mots encore en cours de recherche, la loupe referme la recherche qu’elle a ouverte, et Échap rend la main au champ d’Explorer.

## [1.29.0] - 2026-11-23

### Added

- **La recherche trouve aussi vos groupes, vos listes, les listes des membres et les sagas** : la loupe de la barre de navigation et le champ d’Explorer les rangent à côté des films, des membres et des soirées, avec le nombre de films ou de membres de chacun.

## [1.28.0] - 2026-11-23

### Added

- **Une recherche dans la barre de navigation** : une loupe, sur ordinateur comme sur téléphone, cherche à la fois les films et séries, les membres et vos soirées, et range les résultats par type pendant la frappe. Le champ d’Explorer fait la même recherche, et « Voir tous les films et séries » mène toujours à la recherche complète.

## [1.27.2] - 2026-11-22

### Changed

- **La page d’un groupe et Mes groupes refaites** : la page d’un groupe s’ouvre sur une bannière tirée de son dernier film gagnant, ses membres et ses chiffres (soirées, films gagnants, note moyenne, soir le plus fréquent). À venir dit qui vient dans la carte de la prochaine soirée, puis les films, le classement et les membres passent en onglets. Mes groupes présente chaque groupe en grande vignette, son dernier film en fond.

## [1.27.1] - 2026-11-22

### Fixed

- **Une soirée en suspens ne passe plus pour la prochaine soirée d’un groupe** : la page du groupe la range à part sous « En suspens », la présence des membres suit la vraie prochaine soirée, et Mes groupes n’annonce plus que des soirées à venir.
- **Le bouton Proposer un film ne se coupe plus en deux sur téléphone** dans la carte de la prochaine soirée d’un groupe.

## [1.27.0] - 2026-11-21

### Added

- **Des statistiques de profil réunies et expliquées** : sous le nom, un résumé (soirées, films gagnants, série) mène à une section Statistiques en bas du profil. Chaque chiffre y dit ce qu’il compte (soirées organisées ou rejointes, part de films gagnants, note moyenne), le rythme se lit mois par mois et jour par jour avec la série et son record, les genres préférés en part des films proposés, et les listes publiques s’ouvrent depuis l’en-tête.

## [1.26.1] - 2026-11-20

### Changed

- **Le classement d’un groupe compare toutes les soirées de ses membres** : chaque membre est classé sur l’ensemble de ses soirées terminées, avec ce groupe ou non, et plus seulement sur celles du groupe. La stat Présence devient Soirées, le nombre de soirées terminées de chacun.

## [1.26.0] - 2026-11-20

### Added

- **Un classement dans chaque groupe** : la page d’un groupe classe ses membres sur la stat de votre choix, note des films proposés, victoires, votes reçus, flair, films inédits, présence, organisation ou générosité, avec un podium et la raison de ceux qui ne sont pas encore classés.

## [1.25.0] - 2026-11-20

### Added

- **Modifiez votre profil depuis votre profil** : le bouton Modifier mon profil ouvre une page qui réunit votre nom, votre pseudo, votre bio, votre avatar, votre bannière, votre couleur, vos favoris et la visibilité du profil, avec l’aperçu du résultat en haut. Le pseudo ne change qu’une fois sa disponibilité vérifiée, et les favoris se choisissent parmi vos films vus et votre liste.

### Fixed

- **Les fenêtres qui montent du bas de l’écran prennent toute la largeur du téléphone** : certaines s’arrêtaient à quelques millimètres du bord droit.

## [1.24.0] - 2026-11-20

### Added

- **Votre couleur se voit sur votre profil et en soirée** : la couleur choisie dans vos préférences teinte votre profil pour tous ceux qui le visitent (chiffres, boutons, fondu de la bannière, contour de l’avatar) et entoure votre avatar dans les soirées.

### Changed

- **Une palette de couleurs plus variée** : Turquoise, Citron vert et Or remplacent Cyan, Indigo et Rouge, pour huit couleurs bien distinctes. Si vous aviez choisi une couleur retirée, la plus proche la remplace.

## [1.23.0] - 2026-11-20

### Added

- **Importer d’un coup toutes vos listes Letterboxd** : dans Intégrations, la carte Import Letterboxd lit le fichier d’export que Letterboxd vous donne et ajoute toute votre watchlist et tous vos films vus, avec leur note et leur date, sans rien ajouter deux fois. Les titres ambigus se choisissent comme pour la synchronisation, qui suit ensuite vos nouveaux ajouts.
- **Un film devient favori depuis sa page** : le bouton Favori l’ajoute aux trois favoris de votre profil ou l’en retire, et quand les trois places sont prises, vous choisissez celui qu’il remplace.

### Changed

- **Le profil montre les films vus sur Movie Picker** : la rangée, sa page et la liste qu’on en enregistre ne gardent que les films vus en soirée, sans ceux de Letterboxd ni ceux marqués à la main. Votre liste « Films vus » de Mes listes les garde tous.
- **La carte Letterboxd des réglages se lit d’un coup d’œil** : votre compte, À voir, Films vus et la synchronisation ont chacun leur ligne, avec les mêmes espacements et les mêmes boutons que les autres réglages.

### Fixed

- **La synchronisation des films vus Letterboxd fonctionne de nouveau** : Letterboxd ne laisse plus lire la liste entière, Movie Picker recopie donc vos films sortis récemment et ceux de votre journal, et dit combien n’ont pas pu être lus. Jusqu’ici, plus rien n’arrivait.

## [1.22.0] - 2026-11-20

### Added

- **Les groupes d’amis, pour ne plus envoyer de lien** : créez un groupe depuis le menu du compte, invitez vos amis une seule fois, et chaque soirée rattachée au groupe arrive dans leur page Mes soirées avec une notification. Une soirée qui se répète reste dans le groupe, et la page du groupe montre la prochaine soirée, qui vient et les films gagnants.

## [1.21.0] - 2026-11-20

### Added

- **Toutes les listes se lisent de la même façon** : la page d’une saga ou d’une sélection d’Explorer reprend celle d’une liste, avec le résumé de la saga, « Piocher un film » et la vue en liste, et la page des sagas les présente une par ligne comme Mes listes, avec vos films vus.

### Changed

- **Le haut des pages de listes prend moins de place** : les affiches de la liste à côté du titre, le nombre de films et de vus sur une seule ligne, avec qui la remplit juste en dessous, la description repliée sur deux lignes et les outils sans cadre. Sur téléphone, les films arrivent plus haut.

## [1.20.0] - 2026-11-20

### Added

- **Une bannière en haut de votre profil** : l’image d’un film, choisie parmi des suggestions ou dans n’importe quel film, ou votre propre image recadrée, qui se fond dans la page sous votre nom.

## [1.19.0] - 2026-11-19

### Added

- **Les films vus, les films proposés et les propositions gagnantes d’un membre s’enregistrent dans Mes listes** : depuis son profil, comme une liste publique, et ils suivent ses ajouts.

## [1.18.0] - 2026-11-19

### Added

- **Les films de toutes vos soirées réunis sur une page**, dans Mes listes et depuis Mes soirées : retrouvez un film croisé un soir sans vous rappeler de quelle soirée il venait, qu’il soit proposé par vous ou par un autre, avec les gagnants signalés.

## [1.17.0] - 2026-11-19

### Added

- **Mes listes reprend vos films proposés et vos propositions gagnantes** : deux raccourcis à côté de « À voir » et « Films vus », sans passer par votre profil.

## [1.16.3] - 2026-11-19

### Fixed

- **La politique de confidentialité liste toutes les étapes que Movie Picker compte**, et dit ce que l’onglet retient pour ne compter chacune qu’une fois.

## [1.16.2] - 2026-11-19

### Fixed

- **Sur Safari, quitter une page encore en chargement ne la recharge plus** à la place de celle demandée.

## [1.16.1] - 2026-11-19

### Changed

- **« Proposer une idée » et « Signaler un problème » s’ouvrent en feuille sur téléphone**, avec la poignée pour les fermer d’un glissement, comme les autres fenêtres.
- **La liste d’abonnés porte le même titre partout**, « Abonnés et abonnements », quel que soit l’onglet ouvert.

### Fixed

- **Les anciens iPhone retrouvent les couleurs douces de l’app** : sur iOS 15, fonds teintés, bordures, survols et contours de focus étaient invisibles.
- **Le fond assombri derrière les fenêtres et les feuilles revient sur iPhone 8 et X** (iOS 16, et iOS 17 jusqu’à 17.3), où la page restait en pleine lumière derrière.
- **En paysage, plus rien ne passe sous l’encoche** : en-tête, pages et pied de page lui laissent sa place, la bande-annonce tient entière à l’écran et le texte ne grossit plus en tournant le téléphone.
- **Sur iPhone, plus de flash gris au toucher**, les champs de date vides gardent leur hauteur et le remplissage automatique du trousseau ne colore plus les champs en jaune.
- **Les confettis du tirage s’affichent aussi sur iOS 16 et plus ancien.**
- **Le pied de page ne glisse plus quand la barre de Safari se replie ou se déplie.**

## [1.16.0] - 2026-11-18

### Added

- **Des totaux anonymes pour savoir ce qui sert vraiment** : Movie Picker compte lui-même, par jour, sans cookie ni identifiant, quelques étapes (ouverture du lien d’une soirée, inscription, arrivée dans une soirée, ouverture d’un récap, pioche, synchronisation Letterboxd), pour voir où décroche une personne invitée. Si vous refusez la mesure d’audience, votre navigateur n’envoie plus ceux qui partent de lui ; la politique de confidentialité détaille le tout.

## [1.15.5] - 2026-11-18

### Changed

- **Toute l’application vous vouvoie** : les notifications, l’e-mail de réinitialisation du mot de passe, l’aperçu d’une invitation partagée et trois messages de l’application qui vous tutoyaient encore.

### Fixed

- **Les films gardés pour « À voir » depuis Letterboxd conservent leur durée**, comme ceux marqués vus, et le filtre par durée les retrouve.

## [1.15.4] - 2026-11-18

### Changed

- **Menus, listes déroulantes et fenêtres se ressemblent partout** : même surface, même croix de fermeture, mêmes boutons en bas (Annuler à gauche, l’action à droite), une ouverture en fondu, et un menu qui s’ouvre vers le haut quand la place manque en bas de l’écran.
- **Le tri sur téléphone propose les deux sens**, Croissant et Décroissant, au lieu d’une entrée qui inversait le sens en affichant le sens actuel.
- **Une confirmation de suppression place le curseur sur Annuler**, pour qu’Entrée ne supprime rien par mégarde ; « Terminer la soirée » n’est plus présenté comme une action dangereuse.

### Fixed

- **Les menus ne passent plus sous la barre du bas ni sous la carte suivante** : sur téléphone, le menu d’un film de la soirée s’ouvre au-dessus de la barre, et le menu d’une carte de Mes soirées passe devant la carte d’en dessous.
- **La bande-annonce garde un titre et une croix lisibles en thème clair.**
- **Les fenêtres ne coupent plus leur contenu sur un petit écran** : consentement aux cookies, photo de profil et réglages de la soirée défilent jusqu’à leurs boutons.
- **Le pied de la feuille « Proposer un film » reste en bas de l’écran**, même quand la recherche est vide.
- **Fermer un panneau de filtres ou le choix d’emoji rend la main au bouton qui l’a ouvert**, au clavier comme au lecteur d’écran.
- **Un lecteur d’écran annonce le tri en cours** dans les menus de tri.

## [1.15.3] - 2026-11-18

### Changed

- **Une soirée à plusieurs films reste ouverte jusqu’au dernier tirage** : passé l’heure de la soirée, l’hôte peut encore tirer les films suivants, la soirée n’est plus annoncée en suspens quand un film est déjà choisi, et « Terminer la soirée », sur la soirée ou dans À traiter de Mes soirées, la clôt avec les films déjà tirés. Le film tiré compte comme vu dès la fin de la soirée.
- **Vos propositions gagnantes suivent la confidentialité de vos films vus** : quand vos films vus sont privés, les autres membres ne voient plus vos propositions gagnantes, ni leur nombre, ni leur note moyenne.
- **Un film ajouté à une liste ou marqué comme vu prend le titre, l’année, la note et la durée de TMDB**, y compris les films vus importés depuis Letterboxd.

### Fixed

- **L’en-tête reste en place d’une page à l’autre** : changer de page ne cache plus l’en-tête, le pied et la barre du bas derrière le chargeur, et la synchronisation Letterboxd ne repart plus à chaque page.
- **Les pages publiques ne clignotent plus à l’ouverture** : sur Soutenir, Comment ça marche ou les sélections de films, le titre ne disparaît plus un instant derrière le chargeur.
- **Les affiches d’une longue liste s’affichent toutes**, au lieu de rester vides au-delà de la trois-centième.
- **Pendant une soirée, le passage à en cours, terminée ou en suspens et l’ouverture des notes s’affichent tout de suite**, sans plusieurs minutes de retard.
- **Un vote fait sur un réseau faible part dès que la connexion répond de nouveau**, et retoucher un vote en attente ne l’annule plus. Sur la page d’un film, un vote fait hors ligne puis refusé par la soirée est signalé.
- **Relancée sans réseau, l’application ouvre la dernière soirée consultée** sous la bannière « Données en cache, reconnexion en cours. », au lieu d’une page d’erreur.
- **Un invité qui vient de rejoindre une soirée apparaît tout de suite en ligne** pour les autres, et VoiceOver annonce qui est en ligne ou propose un film dans la liste des participants.
- **La note moyenne de la page d’un film ne compte plus les notes d’un film retiré des gagnants** de sa soirée.
- **La page des films vus d’un profil affiche et compte tous ses films**, au lieu de s’arrêter à 200.
- **Après une connexion par mot de passe, les listes publiques et les profils montrent tout de suite votre progression et vos abonnements**, et l’avis de déconnexion en attente disparaît.
- **La recherche d’une liste, ainsi que la recherche et le tri de Mes listes, sont conservés au retour de la page d’un film**, et le tri et les filtres choisis sur une liste ne s’appliquent plus à vos autres listes.
- **Une watchlist rendue privée indique qu’elle n’est pas publique**, au lieu de « Ce profil n’existe pas ».
- **Depuis la page d’un film, « Voir la saga » et « Tout voir » affichent le nom de la saga ou « Films similaires à » suivi du titre**, au lieu d’un titre générique.
- **Une invitation à une liste restée sans réponse expire au bout de 90 jours** : elle libère sa place et l’hôte peut la renvoyer.
- **Un réseau faible ne recharge plus la page en pleine saisie** : seul l’échec de la page demandée déclenche le rechargement qui suit une mise à jour.
- **Sur iPhone, le bas des fenêtres qui s’ouvrent depuis le bas de l’écran ne passe plus sous la barre d’accueil.**
- **Au clavier, fermer « Envoyer un retour » ou le guide d’installation rend le focus au menu du compte.**

### Security

- **Les liens d’invitation à une liste ne sont plus conservés dans les journaux du serveur.**
- **Après la suppression d’un compte, plus rien n’est recréé à son nom**, ni par une session encore ouverte ni par une synchronisation Letterboxd en cours.
- **Refuser la mesure d’audience vaut pour tous les onglets ouverts**, sans avoir à les recharger.

## [1.15.2] - 2026-11-16

### Changed

- **Mes listes se lit d’un coup d’œil** : À voir et Films vus en raccourcis en tête, puis une liste par ligne, rangées en trois sections (Vos listes, Partagées avec vous, Enregistrées), chacune avec son nombre de films vus, avec qui vous la remplissez ou d’où elle vient. Recherche et tri n’apparaissent qu’à partir de sept listes, et le sens du tri se choisit dans le menu.

## [1.15.1] - 2026-11-16

### Changed

- **Les pages s’affichent plus vite à l’ouverture du site** : la page demandée se charge en même temps que l’application au lieu de l’attendre, et la photo d’un profil arrive en priorité. Le bandeau des cookies apparaît d’un léger glissement, sans fondu.

## [1.15.0] - 2026-11-16

### Added

- **La page d’une soirée se met à jour en direct** : propositions, votes et arrivées de participants s’affichent en une à deux secondes, sans recharger la page.
- **Qui est là, qui propose** : la page d’une soirée indique combien de participants sont en ligne, les marque d’un point vert dans la liste des participants et affiche « Alice propose un film… » pendant que quelqu’un cherche un film à proposer.
- **La dernière soirée ouverte reste lisible sans réseau** : sans connexion, elle s’affiche avec ses films et ses votes sous la bannière « Données en cache, reconnexion en cours. ». Proposer un film, lancer la roue ou régler la soirée attendent le retour du réseau.
- **Les votes faits sans réseau partent tout seuls** : un vote posé hors ligne s’affiche aussitôt, marqué en attente, puis part au retour de la connexion. Un vote que la soirée refuse entre-temps est signalé avec sa raison.

## [1.14.0] - 2026-11-16

### Added

- **Ma liste devient Mes listes** : vous y créez, renommez et supprimez vos propres listes à côté d’« À voir », et un film s’ajoute à n’importe laquelle depuis sa page.
- **Les films vus ont leur liste** : « Je l’ai vu » et votre note sur la page d’un film, la liste « Films vus » dans Mes listes, la part déjà vue de chaque liste et l’option pour griser les films vus.
- **Letterboxd remplit aussi vos films vus**, avec la date et la note de chaque film, et « À voir » signale les films absents de votre watchlist Letterboxd. Si votre compte était déjà relié, cette synchronisation reste coupée tant que vous ne l’activez pas dans Compte, Intégrations.
- **Une saga, une sélection d’Explorer ou la liste publique d’un membre s’enregistre dans Mes listes**, reste à jour avec sa source et se copie en liste à vous.
- **Les listes se partagent à plusieurs** : invitez des comptes que vous suivez ou partagez un lien, les membres ajoutent et retirent des films, et chaque film affiche qui l’a ajouté.
- **Les listes deviennent publiques ou privées** : votre profil affiche vos listes publiques et ouvre leur page, et vous choisissez si vos films vus y sont visibles.

## [1.13.0] - 2026-11-13

### Added

- **Les films proposés et les propositions gagnantes d’un profil s’ouvrent en liste** : sur le profil, toucher « films proposés » ou « propositions gagnantes » affiche les films concernés, chacun une seule fois avec le nombre de fois où il a été proposé ou a gagné, avec la recherche, les filtres et le tri des films vus.
- **La note moyenne des propositions** rejoint les chiffres du profil : pour chaque film proposé qui a gagné une soirée, la moyenne des notes de toute la soirée, puis la moyenne de ces films. Elle s’affiche dès que trois de ces films sont notés et permet de voir qui propose les films les plus appréciés.

### Fixed

- **« Propositions gagnantes » compte chaque film gagnant** : une soirée qui retient deux de vos films compte désormais deux propositions gagnantes, et non une.

## [1.12.1] - 2026-11-12

### Fixed

- **En revenant de la page d’un film, la liste reprend là où vous étiez** : recherche, filtres, tri, films déjà chargés et position dans la page dans Explorer et les collections d’un profil, genre et plateforme choisis sur l’accueil, tri de la soirée, et tirage au hasard de votre liste.
- **La page d’un film ou d’une série s’ouvre plus vite** depuis les listes et les soirées, affiche un état de chargement, garde ses boutons inactifs tant que le titre n’est pas connu, propose de réessayer si ses informations ne chargent pas et ramène à l’accueil quand le titre n’existe pas.
- **Sur la page d’un film ouvert depuis une soirée, un vote refusé parce que tous vos votes sont posés vous l’explique**, et un ajout à votre liste qui échoue s’affiche au lieu de passer inaperçu.
- **La rubrique « Dans vos soirées » d’une page de film se met à jour** après une proposition ou un film marqué comme vu.
- **Le bouton Retour du navigateur se comporte comme attendu** : après avoir retiré un film d’une soirée depuis sa page, il ne ramène plus sur la même soirée, et les anciens liens vers un film s’ouvrent sans erreur puis ramènent à la liste d’où ils venaient.
- **Les pages de séries parlent de série**, et la phrase d’accroche d’un film suit la ponctuation de la langue choisie.
- **« Nouvelle soirée » ne crée plus de soirée en double** : fermer la fenêtre pendant la création ne la crée plus sans vous le dire, la fenêtre reste ouverte jusqu’au lien d’invitation, et son menu « Calendrier » s’affiche en entier.
- **Recharger une soirée tout juste créée, ou y revenir depuis la page d’un film, ne rouvre plus « Proposer un film »** ni l’avertissement sur les options.
- **« Créer une soirée » s’ouvre sur place depuis l’accueil**, l’annuler vous y laisse, et la fenêtre s’ouvre sans délai au premier appui sur téléphone. Le lien de création ouvert avec une session expirée n’affiche plus la fenêtre par-dessus la page de connexion.
- **Au clavier, les flèches parcourent les jours et les heures de « Nouvelle soirée »** sans entrer dans le champ « Autre » ; Entrée ou Espace l’ouvre. En refaisant une soirée, la pastille mise en avant dans les règles est bien celle que vous refaites.
- **Sur téléphone, toucher le logo ne déclenche plus son animation.**
- **Le profil se charge plus vite et compte tous vos films vus**, au-delà de 200. La watchlist et les films vus y affichent un état de chargement et un bouton Réessayer quand ils n’ont pas pu être chargés.
- **Sur téléphone, les chiffres d’un profil passent à la ligne** au lieu de défiler hors de l’écran, et sa watchlist se lit dans l’ordre où elle s’affiche.

## [1.12.0] - 2026-11-12

### Added

- **Créer une soirée sans quitter l’écran** : « Nouvelle soirée » n’est plus un onglet mais un bouton dans l’en-tête (« Créer » dans la barre du bas sur téléphone), qui ouvre une fenêtre par-dessus la page. On y choisit le jour d’un clic (ce soir, demain, le week-end) et l’heure, le nom suit la date, l’ambiance se choisit en une puce, et les règles s’ouvrent dans leur propre fenêtre, sans perdre la saisie : on part des réglages par défaut, de votre dernière soirée ou de l’un de vos modèles, puis on ajuste chaque règle.
- **Le lien à envoyer dès la création** : une fois la soirée créée, la fenêtre donne son lien à copier ou à partager, l’ajout au calendrier, et ouvre la soirée prête à proposer le premier film.

### Changed

- **Les « templates » s’appellent désormais des « modèles »**, à la création d’une soirée comme dans ses réglages.

## [1.11.2] - 2026-11-12

### Changed

- **Le clap du logo claque au survol** : en haut de chaque page, passer la souris sur le logo fait s’ouvrir et se refermer le clap, une fois, comme pendant un chargement.

## [1.11.1] - 2026-11-12

### Changed

- **Le profil public montre d’abord les films** : l’identité et le bouton Suivre en tête, une ligne de chiffres (films vus, soirées, propositions, votes), puis les favoris en grand à côté de la watchlist en affiches et les films vus, chacun une seule fois. Les soirées des six derniers mois et les genres préférés ferment la page, et la flamme n’apparaît que pendant une série en cours.

## [1.11.0] - 2026-11-12

### Added

- **Chaque film a sa propre page** : la fiche qui s’ouvrait en fenêtre devient une vraie page, avec son adresse à partager. On y trouve le synopsis en entier, les vidéos, la distribution avec photos et rôles, l’équipe, le titre original, le public, la langue, les pays, le budget, les plateformes de streaming, la note TMDB et celle de vos soirées. En dessous : la saga, les films du même réalisateur et les films similaires.
- **Le film dans vos soirées** : la page dit dans combien de vos soirées il a été proposé, s’il a gagné, la note donnée après la séance et qui l’a déjà vu.
- **Depuis une soirée, la page garde la soirée sous la main** : une barre en haut montre qui a proposé le film et son score, avec Pour, Contre et « Déjà vu » ; « Exclure du tirage » et « Retirer » sont dans le menu « … ». Sur téléphone, le vote passe dans une barre en bas de l’écran, à portée de pouce.

## [1.10.1] - 2026-11-12

### Changed

- **« Proposer un film » s’ouvre dans une fenêtre** : au centre de l’écran sur ordinateur, sur toute la hauteur sur téléphone, sans faire défiler la page. Elle montre tout de suite vos recherches récentes et les films de votre liste, chaque film avec son année, sa durée, sa note TMDB et s’il est en streaming. Un clic sur le titre ouvre un aperçu où ajouter un mot pour convaincre ; un film déjà proposé dit par qui et se vote d’ici ; chaque proposition se confirme et peut s’annuler.
- **La recherche de films dit seulement « En streaming » ou « Pas en streaming »**, avec les plateformes incluses dans l’abonnement, aussi depuis Ma liste et les favoris. Les résultats restent affichés après un ajout, et une recherche sans résultat n’entre plus dans l’historique.

## [1.10.0] - 2026-11-12

### Added

- **Explorer ouvre sur votre prochaine soirée** : en haut de la page, la recherche côtoie votre soirée en cours ou la plus proche, ou la roue pour en créer une, sur un fond d’affiches qui glisse lentement. Sur téléphone, une loupe apparaît dans l’en-tête dès que la recherche sort de l’écran.
- **Des affiches qui réagissent au survol** : au survol, une affiche grandit et montre son titre, son année, sa note et sa durée, avec Ma liste et Proposer à portée de clic. Les affiches des cartes de soirée s’écartent au survol.
- **Chaque sélection d’Explorer a sa forme** : Pour vous en onglets, un top 10 des tendances, Au cinéma à côté des films les plus proposés, des éventails d’affiches pour les thèmes et des piles pour les sagas.

### Changed

- **Plus de titre sous les affiches** : il apparaît au survol, et le menu à trois points laisse place à la barre Ma liste et Proposer. Le lien Letterboxd reste dans la fiche du film.

## [1.9.1] - 2026-11-11

### Changed

- **Le film tiré au sort montre sa durée, sa note TMDB et où le regarder** : dans la fenêtre qui annonce le gagnant comme dans la carte du film en haut de la soirée, où les plateformes de streaming reviennent.
- **Une soirée à plusieurs films se parcourt par une bande au-dessus de la carte** : chaque film y dit s’il reste à noter ou donne sa moyenne, et la carte garde la même forme qu’avec un seul film, les notes à côté.
- **Les notes d’un grand groupe restent lisibles** : au-delà de six notes, l’échelle passe en points et seul votre avatar y reste ; la liste montre cinq personnes, vous d’abord puis de la meilleure note à la moins bonne, et s’ouvre sur les autres.
- **Une soirée en solo affiche simplement votre note**, sans panneau des notes du groupe.

### Removed

- **« Noter ce film » quitte l’en-tête et la barre du bas** : il reste dans la carte du film. Le lien vers le récap n’apparaît plus qu’une fois la soirée terminée.

## [1.9.0] - 2026-11-11

### Added

- **Apparence et langue se règlent depuis le menu du compte** : le menu s’ouvre sur votre profil public, regroupe idées et problèmes dans « Envoyer un retour » et signale les nouveautés que vous n’avez pas encore lues.

### Changed

- **Mes soirées tient sur une seule page** : les soirées à traiter, puis celles à venir, puis l’historique classé par mois. Chaque soirée à venir montre sa date, les trois films les mieux notés en affiches et ce qui vous attend (« À vous de voter », « Proposez le premier film »), chaque soirée passée son film, sa note et votre note.
- **Le haut de la page d’une soirée est plus simple** : le retour et les boutons passent au-dessus du titre sur ordinateur, le thème au-dessus du titre, le compte à rebours en bout de ligne. « Proposer un film » devient l’action principale jusqu’au premier tirage, « Lancer la roue » et « Choisir moi-même » partagent un bouton, et retirer un gagnant, repartir de zéro ou clôturer sans film passent dans « Gérer le tirage ».
- **La liste des participants s’ouvre dans une fenêtre** : au centre de l’écran sur ordinateur, depuis le bas sur téléphone.

### Removed

- **La recherche, les filtres, le tri et les statistiques de l’historique** : les statistiques restent sur votre profil.

## [1.8.0] - 2026-11-11

### Added

- **Journal des versions** : toutes les versions de Movie Picker et ce que chacune a ajouté, changé ou corrigé, sur une page ouverte à tous depuis le lien « Journal des versions » du pied de page.

### Removed

- **La fenêtre « Quoi de neuf » et la pastille « Nouveautés » de la barre du haut** : plus rien ne s’ouvre de lui-même après une mise à jour, le journal des versions les remplace.

## [1.7.2] - 2026-11-11

### Fixed

- **L’icône d’onglet existe aussi pour les navigateurs qui la demandent en `favicon.ico`**, et les icônes de l’app installée se mettent à jour au lieu de rester un an en cache.

### Changed

- **Le logo se redresse et s’anime pendant le chargement** : le clap claque à l’ouverture de l’app et entre deux pages, et le nom s’écrit « movie picker », avec le point du i de « picker » en cyan. L’onglet, les icônes de l’app installée et l’aperçu des liens partagés suivent.

## [1.7.1] - 2026-11-11

### Security

- **Une connexion Google ou GitHub reste liée au fournisseur qui l’a délivrée** : tout écart est refusé avant d’ouvrir une session.
- **Le mail de réinitialisation ne cite plus votre nom** et part au plus cinq fois par jour vers une même adresse.
- **Supprimer un compte sans mot de passe ou y délier un fournisseur demande une connexion récente.**
- **Les photos de profil sont limitées à ce que l’application produit**, et leur nombre total est plafonné.
- **Une même personne reçoit au plus cinq invitations par jour d’un même hôte**, et couper les invitations les retire aussi de la boîte de réception.
- **Une session fermée depuis un autre onglet ou appareil déconnecte aussi cet onglet**, sans rechargement.
- **Une déconnexion sans réseau est signalée comme non confirmée**, puis relancée au retour de la connexion.
- **Retirer son consentement efface l’identifiant de mesure d’audience du navigateur.**
- **L’inscription et les sections à clé libre de l’accueil sont bornées par heure et par adresse**, ce qui freine les essais automatisés d’adresses et les appels au catalogue.
- **La chaîne de livraison se resserre** : la garde de déploiement partiel refuse une comparaison tronquée, l’image de production se construit sans cache partagé, toute CVE critique bloque, et le contrôle IAM repère un compte étranger ou un propriétaire de plus. Le retour arrière vise désormais une release nommée, sonde sa cible avant de basculer le trafic, et a été répété pour de vrai en recette.

### Fixed

- **Le film tiré reste caché aux participants jusqu’à l’arrêt de la roue**, et la feuille de note ne s’ouvre plus par-dessus la roue.
- **Retirer un participant ou un film après l’annulation d’un tirage efface aussi ses notes** : la moyenne et le récap restent justes.
- **Une limite égale au maximum (15 films, 300 participants) est enregistrée comme une limite**, et non comme « sans limite ». À la création, une limite invalide affiche une erreur au lieu d’être remplacée en silence.
- **La note de pitch se lit et s’écrit en vue liste, donc sur téléphone**, et l’hôte peut la supprimer.
- **Le récap se met à jour après une note.**
- **L’historique filtré garde « Charger plus ».**
- **Une soirée qui ne se charge pas propose « Réessayer ».**
- **Une notification du film ne dit « Ce soir » que le jour même**, sinon elle nomme le jour.
- **Le tirage d’une soirée lointaine est annoncé même si l’hôte a quitté la page pendant la roue.**
- **Un incident chez un destinataire ne prive plus les suivants de leur notification**, et le rappel de note arrive dans la boîte même si le premier passage a échoué.
- **Un vote ou une marque « vu » envoyé pendant le retrait du film ou du participant est refusé.**
- **Le lancement de la roue depuis le bandeau « en suspens » ne peut plus partir deux fois.**
- **Une note en échec reste signalée après la fermeture de la feuille.**
- **Rejoindre une soirée met le compteur à jour tout de suite.**
- **Le film tiré et l’échec d’un vote sont annoncés aux lecteurs d’écran**, et les confettis respectent la réduction des animations.
- **La page ne défile plus derrière une fenêtre ou une feuille ouverte.**
- **Si l’application ne peut pas démarrer, un message propose de recharger la page**, et « Réessayer » recharge vraiment après un fichier manquant.
- **Une requête bloquée s’arrête avec un message clair** au lieu de tourner sans fin.
- **La bannière de cookies et les boutons de connexion ne clignotent plus** au chargement des pages publiques.
- **L’application installée s’ouvre hors ligne.**
- **Tab ferme les menus et les listes déroulantes.**
- **Un lien de connexion mal formé ne fait plus planter la page.**
- **Les durées des films restent affichées sur l’accueil quand TMDB limite ses réponses.**
- **La mesure d’audience ne s’arrête plus après la première page vue**, et une page vue ne compte plus deux fois.
- **Un lien d’invitation partagé montre à nouveau le titre, la date et le thème de la soirée**, puis l’affiche du film une fois choisi, au lieu de l’aperçu générique du site. Un lien de soirée inconnu répond « introuvable ».

### Changed

- **Les nouveautés arrivent au fil de l’eau** : chaque amélioration est mise en ligne dès qu’elle est prête, avec son propre numéro de version, au lieu d’attendre une grosse mise à jour.
- **La cloche de notifications ne recharge plus toute la boîte de réception** pour afficher son compteur.
- **La liste de films d’une soirée coûte moins de lectures** : les enrichissements se lisent en une requête et les votes en un agrégat.
- **La synchronisation Letterboxd manuelle s’espace de cinq minutes** et le dit à l’écran.

## [1.7.0] - 2026-11-06

### Added

- **Noter les films vus** : dès que la soirée a commencé, chaque participant note le ou les films choisis, en étoiles à la demi-étoile près, dans l’échelle de son compte, et modifie ou efface sa note sans limite de temps. Tout le monde, visiteur compris, voit les notes et la moyenne, et la note de l’auteur figure sur ses films vus du profil public.
- **Relance du lendemain** : à 10 h, chaque participant qui n’a pas encore noté un film choisi reçoit une notification, push et dans l’application, qui ouvre directement le premier film à noter. Une seule relance par soirée, rattrapée jusqu’à trois jours, désactivable dans les réglages.
- **Page récap publique** : dès qu’un film est choisi, une page partageable et lisible sans compte résume la soirée (films choisis, moyenne, note de chacun), avec « Noter » pour qui ne l’a pas encore fait et « Organise la tienne » pour le visiteur. Le lien partagé montre le titre, le film, la moyenne et l’affiche.
- **Partager sa soirée en story** : une image au format des stories, générée depuis le récap avec son lien, part par le partage natif du téléphone ou se télécharge depuis la page de la soirée.
- **Top 3 de films préférés** : jusqu’à trois films ou séries, choisis par une recherche TMDB, s’affichent sur le profil public et se modifient depuis les paramètres.
- **Photo de profil** : téléverser une photo, la recadrer dans un cercle et en faire son avatar partout dans l’application, robots et emojis restant disponibles ; un compte créé avec Google part avec sa photo Google.
- **Piocher un film au hasard dans sa liste** : un bouton tire un titre parmi les films à voir, à proposer dans une soirée en un clic.
- **Le site s’appelle désormais `www.movie-picker.fr`** : l’adresse historique `web.movie-picker.fr` et `movie-picker.fr` y renvoient d’elles-mêmes, en gardant la page demandée, donc un lien de soirée ou un courriel déjà reçu continue d’ouvrir la bonne page ; `www` et l’adresse nue répondent enfin en HTTPS. L’hébergement du site est passé sur Firebase Hosting, à côté de l’API, et une adresse tapée avec une barre finale est ramenée sur sa page.
- **Un environnement de recette, `staging.movie-picker.fr`** : une seconde instance de l’API et du site, avec sa propre base et ses propres comptes de connexion, décrite en code à côté de la production ; chaque livraison y passe d’abord, et la production ne part que si la recette sert exactement le même commit, avec la même image de conteneur, sans reconstruction. La recette n’est pas indexée par les moteurs de recherche.
- **L’infrastructure commence à s’écrire en code** : une arborescence Terraform dédiée, aux versions épinglées, avec un état distant versionné et verrouillé, et une porte `fmt` + `validate` jouée dans la vérification locale comme dans la CI.
- **La production GCP est décrite et importée** : le registre d’images et sa rétention, le service qui sert l’API avec son domaine, et les quatorze secrets avec le droit de les lire, en trois modules réutilisables, sans qu’aucune ressource n’ait été recréée. Le workflow mensuel qui reposait la rétention du registre disparaît, la description la porte.

### Security

- **Le serveur refuse une adresse e-mail de plus de 254 caractères et une adresse d’affiche démesurée**, qui remplissaient la base à chaque inscription ou chaque film proposé et repartaient vers chaque participant.
- **Une suggestion d’idée ne crée plus de liens vers les tickets d’autres projets GitHub** et ne peut plus masquer la fin du ticket publié (référence, page, captures) par un commentaire HTML.
- **Le jeton d’hôte et l’adresse IP ne partent plus vers le suivi d’erreurs** : les en-têtes qui les portaient étaient transmis tels quels à Sentry avec chaque erreur et chaque requête échantillonnée, et les requêtes échantillonnées gardaient aussi le `?host=` d’un ancien lien. Seuls quelques en-têtes sans donnée personnelle (langue, format, navigateur) y partent désormais, ce qui écarte aussi les autres en-têtes porteurs de l’adresse IP, les cookies et la page d’origine.
- **Les codes de connexion Google et GitHub ne s’écrivent plus dans les journaux du serveur** au retour du fournisseur.
- **Le pseudo d’un profil privé ne s’affiche plus dans les notifications des autres** : rejoindre une soirée, y proposer un film ou suivre quelqu’un laissait voir son pseudo, et un lien vers un profil introuvable.
- **Retirer son consentement aux mesures d’audience est respecté même pendant le chargement** : un refus donné dans les premières secondes pouvait être annulé par la fin du chargement de PostHog, qui reprenait alors la mesure.
- **Le choix des cookies se modifie depuis le pied de page** (« Gérer les cookies ») : une fois le bandeau validé, il n’existait plus aucun moyen de retirer son accord.
- **Une adresse de retour piégée après la connexion ne fait plus planter la page** : un lien de connexion dont l’adresse de retour cachait une tabulation ou un saut de ligne menait vers un autre site et bloquait l’application.
- **Une soirée ne s’ouvre plus que par son lien**, plus par son identifiant interne.
- **Les adresses de soirée sont vérifiées avant tout appel au serveur** : le code de la soirée est encodé dans chaque requête, une adresse malformée affiche « soirée introuvable », et l’ajout à l’agenda ne laisse plus passer de saut de ligne.
- **Changer ou réinitialiser son mot de passe coupe aussi les notifications push** des appareils abonnés, se déconnecter désabonne le navigateur, et un appareil encore connecté se réabonne de lui-même ; un navigateur ne reçoit plus que les notifications du dernier compte qui s’y est connecté, et seuls les services push de Google, Mozilla, Microsoft et Apple sont acceptés, y compris pour les abonnements déjà enregistrés.
- **Lier un compte Google ou GitHub, ou définir un premier mot de passe sur un tel compte, demande une connexion de moins de dix minutes**, et un fournisseur déjà lié doit être délié avant d’en lier un autre du même fournisseur. Les messages de liaison s’affichent désormais sur la page Intégrations.
- **Les listes d’abonnés et d’abonnements n’affichent plus les profils privés**, sauf au titulaire du profil, et une ligne le signale quand le compteur en tient compte.
- **Une suggestion d’idée ne publie plus ni votre nom ni votre identifiant de compte**, seulement une référence aléatoire, ni l’adresse de la soirée ou du profil d’où elle part ; ses captures (JPEG, PNG, WebP, GIF) perdent leurs métadonnées, position GPS comprise, avant publication, et le formulaire comme la politique de confidentialité disent que le ticket est public.
- **Le jeton d’un lien de réinitialisation ne part plus vers la mesure d’audience ni le suivi d’erreurs** : il quitte la barre d’adresse dès l’ouverture de la page, et les adresses envoyées à PostHog et Sentry masquent les jetons comme le serveur le faisait déjà.
- **L’API refuse de démarrer hors développement sans l’envoi réel des e-mails**, plutôt que d’écrire les liens de réinitialisation dans ses journaux.
- **Une session ne dure plus indéfiniment** : chaque renouvellement repartait de la date de création, si bien qu’une session utilisée chaque jour voyait son échéance reculer de semaines en semaines ; elle repart désormais du dernier renouvellement, et aucune ne dépasse un an. Un cookie volé cesse de fonctionner à l’échéance.
- **Un compte accepte au plus dix appareils abonnés aux notifications**, et la déconnexion retire aussi l’appareil de la liste du serveur, pas seulement du navigateur.
- **Les quotas de requêtes se comptent par compte une fois connecté**, et plus par adresse : toute une soirée sur le même Wi-Fi partageait le même quota. La connexion est aussi limitée par compte, après dix échecs, quelle que soit l’adresse d’où viennent les essais.
- **Le serveur borne ses ressources** : la taille des requêtes (1 Mo, davantage pour les pièces jointes), leur durée, celle des transactions, et la taille de ses caches en mémoire.
- **La sauvegarde ne peut plus supprimer ses propres archives**, seulement celles qui attendent leur vérification, et la copie mensuelle ne dépend plus de la réussite de la sauvegarde du 1er du mois.
- **Les passes planifiées s’authentifient par un jeton signé, plus par un secret partagé** : Cloud Scheduler signe chaque appel avec une identité dédiée et l’API vérifie hors ligne l’émetteur, l’audience et cette identité ; le secret qui voyageait dans un en-tête n’est plus monté, et une passe planifiée qui échoue déclenche désormais sa propre alerte, là où un échec toutes les trente minutes passait sous les seuils des erreurs serveur.
- **Chaque workflow n’assume plus que l’identité de son environnement** : la sauvegarde a la sienne, seule à lire l’adresse de la base ; l’application de l’infrastructure a la sienne, seule à administrer les droits, dans un environnement qu’aucun autre workflow n’utilise ; le déploiement ne lit plus aucun secret ; et la fédération n’accepte chaque environnement que depuis `master`. Le site se construit dans un job sans identité et n’est publié que par un job qui ne construit rien.
- **Les identités de l’infrastructure ne lisent plus aucun objet des buckets** : le rôle pris pour lire le projet Firebase donnait la lecture des sauvegardes à tout le projet, et les liaisons de convenance des buckets la donnaient à toute identité en lecture ; le compte de calcul par défaut, qui lisait encore neuf secrets de production par des liaisons d’avant l’identité d’exécution, et le compte Firebase Admin, qui pouvait frapper un jeton pour l’identité Terraform, sont désactivés. Une revue hebdomadaire relit chaque liaison que Terraform ne voit pas.
- **Le projet ne peut plus être supprimé d’un geste**, chaque lecture d’un secret est journalisée, les dépendances .NET sont verrouillées par empreinte comme celles du site, le site n’autorise plus aucun script en ligne qui ne soit reconnu par son empreinte, et `HTTPS` est imposé aux sous-domaines aussi depuis les domaines personnalisés, ce que seul l’adresse technique du site faisait.
- **Délier Google ou GitHub tient enfin** : la connexion suivante par ce fournisseur le reliait de nouveau au compte sans rien demander, et les sessions ouvertes par lui restaient actives. Il faut désormais le relier depuis Paramètres / Intégrations, un message le dit à la connexion, et délier un fournisseur déconnecte vos autres appareils, pas celui d’où vous le faites.
- **Les limites de connexion, d’inscription et de réinitialisation valent pour tout un réseau IPv6** : un appareil qui changeait d’adresse IPv6 à chaque essai y échappait, elles s’appliquent maintenant au préfixe /64. Les suggestions d’idées se comptent par compte, plus par adresse.
- **Changer son mot de passe annule les liens de réinitialisation en attente** : un lien reçu avant le changement permettait encore d’en choisir un autre après.
- **Les sélections de films ne se laissent plus gonfler par des adresses fabriquées** : un paramètre qu’une rubrique ignore suffisait à la recharger depuis TMDB et à stocker une copie de plus en base pendant six heures ; chaque rubrique ne tient plus compte que de ses propres réglages.
- **Les passes planifiées n’acceptent plus que le jeton signé par Cloud Scheduler** : l’ancien secret partagé, que plus aucun job n’envoyait depuis le 2026-09-21, n’ouvre plus aucune route.
- **La revue hebdomadaire des droits d’accès relit aussi les identités décrites en code** : elle sautait tout compte de service décrit, quel que soit le rôle. Elle compare désormais chaque liaison à l’état Terraform, donc un rôle ajouté à la main à une identité du pipeline, ou une condition retirée, est signalé.
- **Les sauvegardes gardent une copie mensuelle pendant treize mois**, les versions de secret remplacées sont détruites, et les retours arrière se répètent en recette.
- **La fédération GitHub reconnaît le dépôt par son identifiant numérique**, et plus seulement par son nom, qu’un renommage libérerait pour quelqu’un d’autre.
- **La supervision est décrite en code** : les trois sondes de disponibilité, les six politiques d’alerte avec la conduite à tenir que reçoit l’e-mail, le canal et le tableau de bord sont versionnés et appliqués par le même chemin que le reste de l’infrastructure ; la sonde du front vise le domaine canonique et le tableau de bord la lit à nouveau.
- **L’infrastructure ne change plus que par une revue** : un changement de `infra/terraform/` est planifié contre la production et publié en commentaire de sa pull request, puis appliqué sur `master` derrière l’environnement de production, par deux identités sans clé dont l’une ne sait que lire.
- **La chaîne de déploiement s’identifie avec un compte dédié au moindre privilège** : chaque droit est celui d’une commande du pipeline et vise la ressource qu’elle touche (une seule identité sous laquelle déployer, un seul dépôt d’images, deux secrets lisibles sur quatorze, un seul bucket), la fédération avec GitHub et l’identité d’exécution de l’API sont décrites en Terraform, aucune clé n’existe, et le compte par défaut du projet, qui portait tout, n’a plus aucun droit.
- **La clé TMDB ne circule plus dans l’adresse des requêtes que le serveur envoie à TMDB** : l’API accepte le jeton d’accès en lecture de TMDB, envoyé dans un en-tête, et si l’ancienne clé reste en service elle est masquée dans le suivi d’erreurs comme le jeton d’hôte.
- **La sonde de disponibilité de l’API ne relit plus la base à chaque appel** mais au plus toutes les cinq secondes, et n’accepte plus que trente appels par minute et par adresse ; toute route sans plafond dédié reçoit un plafond global de neuf cents requêtes par minute et par adresse.
- **Le serveur tourne sur une image minimale** sans interpréteur de commandes ni gestionnaire de paquets : dix paquets système au lieu de quatre-vingt-dix-sept, aucune vulnérabilité haute connue au lieu de treize, et il refuse de démarrer si les données de fuseau horaire manquent au lieu de planifier les soirées en UTC.
- **Le jeton qui donne les commandes de l’hôte ne transite plus dans l’adresse des requêtes** mais dans un en-tête, et il est masqué dans les journaux du serveur et le suivi d’erreurs.
- **Un compte créé avec un mot de passe ne peut plus être rattaché à Google ou GitHub par simple coïncidence d’adresse e-mail** : il faut se connecter puis lier le fournisseur depuis les paramètres.
- **Durcissements de l’API** : HTTPS imposé pour deux ans aux navigateurs, un e-mail inconnu au login répond dans le même temps qu’un e-mail connu, les affiches proposées ne peuvent venir que de TMDB et le mot de passe est plafonné à 128 caractères.
- **Réinitialiser son mot de passe détache les comptes Google et GitHub reliés** : quelqu’un qui avait ouvert un compte avec votre adresse avant vous, puis y avait relié son propre compte Google ou GitHub, gardait une porte d’entrée après que vous avez récupéré le compte par « mot de passe oublié ». La réinitialisation ferme désormais aussi cette porte, et la page de confirmation le dit.
- **Sur un appareil partagé, l’application ne garde plus en réserve les réponses de votre compte** (profil, soirées, notifications, export de vos données) après votre déconnexion : seules les sélections publiques de l’accueil et les affiches restent en cache, et l’API refuse par défaut toute mise en cache de ses réponses.
- **Le retour arrière du site ne republie plus qu’une archive produite par un déploiement depuis `master`.**
- **Une affiche de la liste « À voir » ne peut plus venir que de TMDB**, comme celles des soirées : une adresse d’image quelconque était acceptée et enregistrée.

### Changed

- **La page d’une soirée se lit de haut en bas** : le titre de la soirée, le retour, les actions et les réglages restent au-dessus du film choisi, jamais dans sa carte, et le film gagnant s’affiche ensuite en grand avec sa note et sa moyenne ; la page récap suit la même hiérarchie.
- **La note s’enregistre toute seule** : choisir une étoile suffit, un échec se réessaie, et le film suivant à noter s’enchaîne depuis la même feuille.
- **La politique de confidentialité décrit la V1.7** : la photo de profil, sa reprise depuis Google à la création du compte, et les notes visibles sur la page récap publique.
- **Des rangées plus épurées sur la page Explorer** : sous chaque affiche ne reste que le titre du film, sans l’année, la note ni la durée, qui se lisent toujours dans la fiche du film et sur les pages « Voir tout ». Les liens « Voir ma liste » et « Voir les N films » perdent leur soulignement au profit d’un texte gris suivi d’une flèche, qui s’éclaire au survol, et les flèches de défilement se centrent sur les affiches. La rangée « Les plus proposés » garde le nombre de soirées sous chaque titre.
- **Le code reste à zéro remarque SonarCloud** : les vingt-sept remarques ouvertes, les seize acceptées ou écartées à la main et les trois blocs dupliqués sont corrigés dans le code, et la CI refuse désormais toute branche qui en porterait une, qui descendrait sous A sur une note, dupliquerait du code ou ferait baisser la couverture ; les règles de SonarCloud tournent aussi dans la vérification locale, avant chaque envoi.
- **Les écrans parlent le même langage visuel** : un même lien de retour en haut des pages secondaires (compte, formulaires, listes, profil, soirée), des titres de page à la même taille, les mêmes pastilles de compteur sur les filtres, la cloche et les onglets, le même encart « Réessayer » quand un bloc ne charge pas, les mêmes états vides, et la création de soirée prend la carte des pages de connexion. Un bouton de filtre ou de menu ouvert se teinte de la couleur d’accent au lieu de changer de forme.
- **La recette est surveillée** : une sonde vérifie son API toutes les cinq minutes et prévient par e-mail avant qu’une livraison ne bute dessus. Une alerte signale aussi un compte connecté bloqué par les quotas ou une connexion bloquée après trop d’échecs. Le site n’est plus publié quand la nouvelle version de l’API échoue à sa validation.
- **Lighthouse ne se joue qu’à la mise en recette** : la même mesure, sur le même build local, ne se rejoue plus en production, qui exige déjà que la recette serve ce commit ; neuf minutes de moins par livraison et une occasion de moins pour le runner de planter.
- **La description du rôle Terraform sur les secrets dit ce qu’elle garantit** : ne jamais lire une version soi-même, sans prétendre fermer le chemin par lequel une identité fuitée se donnerait le droit ; la politique de refus IAM qui le fermerait demande une organisation Google Cloud, ce que le projet n’a pas, et la limite est écrite.
- **Le dossier technique suit la chaîne telle qu’elle tourne** : l’application Terraform derrière un relecteur et le plan du lundi qui signale une dérive, la sauvegarde surveillée, l’analyse hebdomadaire de l’image de base et de la description Terraform, le journal d’audit gardé 400 jours, la version servie relue après chaque déploiement et chaque retour arrière, la moitié refusée quand l’autre a bougé, le planificateur qui retente ses appels, l’ancienne adresse et son service worker de départ, huit politiques d’alerte, et les trois accès plus larges que leur usage parmi les chantiers ouverts.
- **Le dossier technique dit ce que l’infrastructure est devenue** : la recette, l’infrastructure décrite en code et les identités sans clé rejoignent la section infrastructure, les chaînes d’infrastructure et de sauvegarde rejoignent les chaînes annexes, les trois jobs du planificateur sont comptés, et les chantiers ouverts sont ceux qui le sont encore : cache partagé, conteneur décrit à deux endroits, planificateur authentifié par secret, dernier jeton de dépôt.
- **La page « Créer une soirée » se lit en trois temps** : le titre, la date et l’heure, puis les options avancées regroupées par phase (ambiance, participants et films, vote et tirage), puis les templates. Le nombre de participants et de films par personne ne sont plus deux compteurs calés sur 300 et 15 mais deux interrupteurs « Limiter », éteints par défaut : une soirée créée sans y toucher n’a plus de plafond affiché, et l’allumer propose 10 personnes ou 3 films, à ajuster. Appliquer un template n’ouvre plus les options : une ligne résume ce qu’il règle, presser sa pastille une seconde fois revient aux réglages par défaut, un bouton « Réinitialiser les options » fait de même, et « Enregistrer en template » se grise tant que la configuration est identique au template appliqué au lieu de proposer un doublon. La barre d’enregistrement rejoint les pastilles dans un même bloc, comme dans les paramètres d’une soirée.
- **Les paramètres d’une soirée suivent la même grille** : trois sections (participants et films, vote et tirage, après la soirée) à la place du bloc « Le déroulé », et les mêmes interrupteurs « Limiter le nombre de participants » et « Limiter les films proposés par personne » que la création, avec le compteur dessous ; éteindre l’un retire le plafond de la soirée au lieu de le poser à 300 ou 15, et une soirée dont le plafond vaut déjà le maximum se lit comme sans limite.
- **Sur téléphone, le choix d’emoji du thème s’ouvre dans une feuille en bas de l’écran** au lieu d’un popover, et « Plus de thèmes » est une pastille qui dit combien de thèmes elle cache.
- **Le mode sombre s’applique aussi aux contrôles natifs** : les icônes calendrier et horloge des champs de date et d’heure ne sont plus noires sur bleu nuit, et les sélecteurs natifs s’ouvrent en sombre.
- **Les textes d’exemple des champs sont lisibles sur Safari** : ils prennent la couleur de texte atténué du thème au lieu du gris clair par défaut du navigateur (2,35:1 sur fond blanc).

- **Le site et l’API sont hébergés chez un seul fournisseur** : le front a quitté AWS pour Firebase Hosting, à côté de l’API sur Google Cloud ; la chaîne de déploiement, le retour arrière et la sonde de disponibilité ne connaissent plus qu’un cloud, et le compte AWS est vide.
- **Les mêmes onglets, menus et pastilles partout** : les onglets de « Mes soirées », de la liste d’abonnés et du choix d’avatar sont le composant d’onglets commun (celui des abonnés n’annonçait pas ses onglets aux lecteurs d’écran), le menu du compte et celui de l’agenda sont le menu commun, les filtres de recherche de films, les thèmes suggérés, l’invitation d’un participant et une dizaine de badges (« Vous », « Complet », « Série », gagnant, date relative, liste masquée) sont la pastille commune, et les boutons « Charger plus », « Tout marquer lu », « Suivre », les votes du détail d’un film et les filtres de liste sont le bouton commun.
- **Le mode de tirage, les candidats Letterboxd et la grille d’avatars partagent une même carte à cocher**, les avatars empilés une même pile, les réglages à interrupteur une même ligne.
- **Les icônes suivent une échelle de huit tailles**, les avatars et les petites dimensions la grille de 4 px, ce qui décale certains dessins d’un ou deux pixels.
- **Tout ce qui se touche fait au moins 44 px** : petits boutons, pastilles de filtre, croix de retrait, interrupteurs, liens dans une phrase, flèches des rangées de films et boutons de carte gardent leur dessin mais répondent au doigt sur une zone plus large.
- **Les croix de fermeture des feuilles et des panneaux, les boutons de renommage et de suppression des modèles de soirée, le bouton des paramètres et celui de l’agenda d’une soirée sont le même bouton à icône que partout ailleurs**, et les badges « Hôte » et « Soutien » la même pastille que les filtres.
- **Le focus clavier reste visible partout** : dix-sept boutons et entrées de menu (menus contextuels, colonnes de la vue liste, notes de film, fournisseurs de streaming, sous-menu « Proposer ») n’avaient pour tout repère de focus qu’un fond à peine teinté ; ils prennent le contour standard.
- **Les boutons d’envoi montrent un spinner pendant l’attente** (connexion, inscription, création de soirée, proposition d’idée, suppression de compte) au lieu de seulement se griser, et les boutons de tri de la vue liste, les badges d’invitation et la pastille « Nouveautés » sont désormais la même pastille que partout ailleurs.
- **Les menus et sélecteurs se pilotent au clavier** : le menu « ⋮ » d’un film et le survol « Proposer dans une soirée » se parcourent aux flèches, Home et End, et Échap les ferme en rendant le focus à leur bouton ; le menu du compte comme celui de l’agenda gagnent les mêmes flèches ; le choix d’emoji du thème et les pastilles de couleur d’accent sont des groupes de boutons radio de 44 px, où les flèches changent la sélection sans fermer la grille.
- **Chaque champ de formulaire annonce son aide et son erreur au lecteur d’écran** (création de soirée, paramètres d’une soirée, compte, mots de passe, proposition d’idée), et l’erreur porte une icône partout, plus seulement dans les paramètres d’une soirée.
- **Le champ de recherche prend le même habillage que les autres champs**, un champ ou un menu désactivé se grise, et les boutons ne se soulèvent plus au survol quand le système demande moins d’animations.
- **Le mode sombre distingue ce qui flotte** : menus, feuilles, modales, infobulles et cartes surélevées se posent sur une surface un ton plus claire que la page, au lieu de compter sur une ombre invisible sur fond sombre ; les séparateurs discrets y sont aussi un peu plus lisibles.
- **La pastille « Nouveautés » suit la couleur d’accent choisie** au lieu de rester verte, et la piste d’un interrupteur éteint est plus foncée pour rester visible.
- **Deux personnes qui modifient la même soirée en même temps ne s’écrasent plus** : deux lancements de roue simultanés donnaient deux gagnants différents, chacun affiché à son auteur et un seul retenu. Le second reçoit maintenant « modifiée entre-temps, rechargez ». Les plafonds de participants, de propositions et de votes tiennent aussi sous des envois simultanés, et retirer un participant ou un film est tout ou rien.
- **L’API démarre et répond plus vite** : les index de la base ne sont plus recréés à chaque démarrage, la session n’est plus relue en base à chaque requête pendant trente secondes, et les rappels de soirée ne lisent plus toutes les soirées ouvertes mais seulement celles dont l’heure approche.
- **La page d’accueil n’attend plus TMDB à chaque redémarrage du serveur** : les sélections de films gardent une copie partagée entre les instances, donc un serveur qui vient de démarrer répond en quelques millisecondes au lieu de 6 à 10 secondes. Deux visiteurs qui arrivent en même temps ne déclenchent plus deux fois le même travail, et les réponses de l’API voyagent compressées.
- **L’application s’affiche plus tôt** : l’outil de suivi des erreurs se charge à la première interaction ou dix secondes après l’affichage, au lieu de retarder le premier rendu, et chaque page demande sept fichiers de moins. Les rangées de l’accueil sont demandées dès l’ouverture et servies depuis le cache du navigateur quand on revient.
- **Un lien de soirée s’ouvre plus vite** : la liste des films part sans attendre les détails de la soirée, et les fenêtres de partage, de paramètres, de proposition et de tirage ne sont chargées qu’à leur première ouverture, soit un tiers de JavaScript en moins pour un invité. L’animation de la roue est plus régulière sur mobile.
- **Une soirée où personne ne bouge ne coûte presque rien** : pendant une soirée, chaque téléphone redemande la page toutes les 3,5 secondes ; le serveur reconnaît maintenant qu’il n’y a rien de neuf et répond « rien n’a changé » sans recalculer la liste des films ni la retransmettre, ce qui divise par sept le travail de la base et le trafic mobile sur une soirée calme. Dès qu’un vote, une proposition, un retrait ou une note arrive, tout le monde reçoit la nouvelle liste comme avant.
- **Les titres d’onglet (« Mes soirées | Movie Picker »), les aperçus de partage, les courriels de réinitialisation et les métadonnées SEO abandonnent le tiret cadratin et le point médian.**

### Removed

- Le bouton « Détails » d’un film, qui n’était plus branché nulle part.

### Fixed

- **La roue pondérée montre enfin le poids de chaque film** : en mode « Pondéré par les votes », le tirage tenait déjà compte des votes, mais la roue dessinait toutes les parts de la même taille. Chaque film y occupe désormais une part à la mesure de ses chances, comme au tirage : un film à +4 a une part cinq fois plus grande qu’un film sans vote, et un film à 0 ou en négatif garde la plus petite.
- **Le menu d’une soirée de l’historique s’ouvre en entier** : dans Mes soirées, les trois points d’une soirée passée ouvraient le menu à l’intérieur de la carte, qui le rognait et décalait son contenu ; « Supprimer la soirée » restait hors de portée. Le menu passe désormais par-dessus la liste.
- **Un rappel de soirée n’arrive plus le lendemain** sur un téléphone resté éteint pendant la soirée : il expire au début de la soirée, et les autres notifications push au bout de deux jours.
- **Une soirée reportée puis de nouveau restée sans film prévient encore l’hôte** qu’elle est en suspens.
- **La notification d’un nouvel abonné au profil privé ouvre la boîte de réception** au lieu d’un profil introuvable.
- **Le lien vers votre profil ne mène plus à une page introuvable quand il est privé** : l’onglet « Profil » sur mobile, le lien de l’invitation d’amis et les nouveautés ouvrent les réglages du compte, et l’adresse de votre propre profil y renvoie aussi.
- **Le récapitulatif de l’historique n’affiche plus de faux zéros quand votre profil est privé** : les films regardés et la série de semaines n’y figurent pas plutôt que de valoir 0.
- **Une session expirée est reconnue même quand la réponse du serveur arrive tronquée**, au lieu de passer pour une coupure réseau.
- **La boîte de réception s’ouvre plus vite** quand ses notifications viennent de nombreuses personnes.
- **Une requête trop volumineuse est expliquée comme telle**, par exemple la confirmation de milliers de films Letterboxd d’un coup : le message demandait de corriger des informations « non valides ».
- **Toutes les captures d’une suggestion d’idée sont publiées** : avec plusieurs images, certaines disparaissaient du ticket sans message.
- **Un mot de passe trop long reçoit le message qui dit la limite** au lieu d’une erreur générique, et une liste envoyée avec un élément vide est refusée proprement au lieu d’une erreur serveur.
- **Une soirée qui a atteint 1 000 films refuse le suivant avec un message clair** : au-delà, le film était enregistré mais n’apparaissait ni dans la liste ni dans la roue.
- **L’export de vos données est complet** : il contient aussi les films que vous avez proposés et leurs notes, vos modèles de soirée, votre compte Letterboxd et votre échelle de notes.
- **Effacer sa bio l’efface vraiment** : l’enregistrement automatique remettait l’ancienne bio dans le champ.
- **Après un tirage, les actions que le serveur refuse ne sont plus proposées** (quitter la soirée, retirer un participant ou un film, ajouter ou modifier une note), et une note ne s’ouvre plus en modification sur une soirée terminée ; « Retirer de mon historique », refusé presque partout, disparaît.
- **Sur une soirée en suspens à plusieurs films, la roue n’annonce plus des tirages qui ne peuvent plus avoir lieu**, et la fenêtre du gagnant montre ses plateformes de streaming.
- **L’heure proposée et l’alerte « date déjà passée » de la création d’une soirée suivent l’heure de Paris**, depuis un appareil réglé sur un autre fuseau.
- **L’historique de « Mes soirées » range dans le bon ordre les soirées d’un même jour**, et le fichier d’agenda respecte la longueur de ligne des calendriers stricts, accents compris.
- **Glisser le curseur de durée n’envoie plus une recherche à chaque cran**, ce qui bloquait la recherche plusieurs dizaines de secondes, et une recherche faite sur les seuls filtres se relance quand on change un filtre, qu’on efface ce qu’on avait tapé ou qu’on change de langue, au lieu de se vider.
- **Les séries répondent aux filtres de genre** Action, Science-fiction, Aventure, Fantastique et Guerre, et un film et une série de même numéro TMDB s’affichent tous deux dans les résultats.
- **Un film ajouté ou proposé depuis les rangées de l’accueil garde ses genres**, et la rangée « Vus par vos amis » se met à jour après un abonnement ou un désabonnement.
- **« Connexion » dans la barre du bas d’une page d’inscription ramène à la soirée d’origine** après la connexion, et les réglages proposent de réessayer quand la session ne répond pas, au lieu d’afficher la page de connexion.
- **La fin de la page de découverte propose de créer une soirée à qui est déjà connecté**, et la notification des films Letterboxd à confirmer ouvre les réglages d’intégrations.
- **Une capture illisible est signalée par son nom, dans la langue de l’interface**, et un nom de fichier trop long est raccourci au lieu de faire échouer toute la suggestion.
- **Le sommaire du dossier technique et le menu des réglages ne passent plus sous l’en-tête** en défilant, et un lien du sommaire amène la section sous l’en-tête plutôt que derrière.
- **Un tirage relancé après une coupure réseau retrouve son gagnant** : quand la réponse d’un tirage se perdait sur une soirée déjà en suspens, le second clic répondait « soirée terminée », et le gagnant n’était jamais annoncé.
- **Le gagnant de la roue est annoncé même si l’hôte quitte la page ou ferme l’application pendant qu’elle tourne** (au plus tard une demi-heure après le tirage), et une erreur au tirage suivant s’affiche dans la fenêtre de la roue, avec un bouton qui montre son attente, au lieu de rester cachée derrière.
- **La roue s’ouvre sur les iPhone restés sous iOS 16** : les confettis faisaient planter la page de la soirée sur Safari avant la version 17.
- **Un film exclu de la roue ne peut plus être tiré au même instant** par un second hôte, ni un film proposé par un participant retiré pendant son ajout survivre à ce retrait.
- **Le plafond de participants tient face à une inscription simultanée** : baisser le plafond pendant qu’un invité rejoignait pouvait laisser six participants dans une soirée limitée à cinq.
- **Un remake se propose à côté du film dont il reprend le titre** : « Le Roi lion » de 2019 était refusé dès que celui de 1994 était proposé.
- **Supprimer la prochaine soirée d’une série arrête la série proprement** : la soirée précédente affichait encore « La prochaine soirée est déjà créée » et bloquait le réglage de récurrence.
- **Une soirée datée de l’an 9999 ne bloque plus les séries des autres hôtes**, et « Mes soirées » ne plante plus sur une date aussi lointaine.
- **Modifier le thème d’une ancienne soirée ne change plus son mode de tirage** : sur une soirée enregistrée sans réglages, la première modification passait le tirage en « pondéré par les votes » et retirait l’aperçu riche.
- **Le thème d’une soirée garde son emoji** quand il n’a pas de texte (« 🎃 ») ou que l’emoji est composé (« 👨‍👩‍👧 Famille ») : il revenait dans le champ texte à la réouverture des réglages.
- **Échap dans le nom d’un modèle de soirée n’annule que ce nom**, sans fermer toute la feuille des réglages.
- **Une soirée commencée entre 1 h et 2 h un jour de changement d’heure** s’affiche, se compte à rebours et s’ajoute à l’agenda à la bonne heure.
- **Une soirée fixée à une heure sautée au passage à l’heure d’été**, comme 2 h 30 le dernier dimanche de mars, commence à 3 h 30 pour le serveur comme pour l’application : ses rappels ne partaient pas, et elle ne passait jamais en suspens ni dans l’historique.
- **La date proposée à la création d’une soirée n’est plus déjà passée** quand on ouvre le formulaire pile à l’heure ou à la demie.
- **Proposer un film depuis Ma liste, l’accueil ou un profil met à jour la soirée et « Mes soirées »**, qui gardaient l’ancien nombre de films jusqu’à cinq minutes.
- **Les réglages de notifications s’affichent sur un navigateur sans notifications push** : sur iPhone hors de l’app installée, on ne pouvait plus couper les notifications de la boîte de réception.
- **Suivre à nouveau quelqu’un ne le notifie plus à chaque fois** : désabonner puis réabonner envoyait une nouvelle notification et un push à chaque clic. La première notification suffit tant qu’elle est dans la boîte de réception.
- **Les films Letterboxd à confirmer ne sont plus signalés chaque jour** tant qu’ils restent les mêmes, un nouveau titre à confirmer est signalé même quand il en remplace un autre, et les titres passés restent comptés comme en attente au lieu de disparaître du récapitulatif.
- **La synchronisation automatique de Letterboxd suit le compte connecté** : elle ne partait plus après un changement de compte sans rechargement, et partait en double pendant la première connexion.
- **Le bouton « Suivre » disparaît sur un abonné au profil privé**, qui renvoyait toujours une erreur, et l’onglet « Rechercher » des abonnés n’est plus proposé sans être connecté.
- **Suivre ou ne plus suivre quelqu’un met à jour toutes les listes et tous les compteurs** concernés, profils, abonnés, abonnements, recherche et invitations d’amis compris.
- **« Voir mon profil » n’est plus proposé quand votre profil est privé**, où il menait à « Ce profil n’existe pas ».
- **Un film ajouté depuis la recherche de Ma liste garde ses genres**, et retirer un film de Ma liste met à jour votre page publique.
- **La recherche d’un utilisateur trouve les noms accentués hors du français** (Šárka, Dvořák, Erdoğan), et le surlignage tombe sur les bonnes lettres après un emoji.
- **« Les plus proposés » compte une fois un film proposé avant et après l’arrivée des séries**, qui était coupé en deux et pouvait disparaître du classement.
- **Un nom Google ou GitHub de plus de 80 caractères ne bloque plus l’enregistrement du profil** : il est raccourci à la création du compte.
- **Changer d’avatar au clavier ne l’enregistre plus à chaque flèche** : les flèches parcourent la grille, Entrée ou Espace choisit, et un échec d’enregistrement s’affiche.
- **Les flèches des choix segmentés vont jusqu’au bout** (thème, échelle de notes) : le focus restait sur l’ancienne option et la sélection ne dépassait pas la voisine.
- **L’échelle de notes signale un enregistrement raté**, et la couleur d’accent choisie juste avant de quitter la page est bien enregistrée.
- **« Parce que vous avez aimé » nomme le bon film** sur un lien partagé ou ancien, au lieu du dernier film vu.
- **Les listes déroulantes annoncent leur valeur aux lecteurs d’écran**, et une bulle d’information rend le focus à son bouton en se fermant.
- **« Copier le lien » fonctionne dans une fenêtre** sur les navigateurs sans presse-papiers moderne, dont le guide d’installation des navigateurs intégrés.
- **Les aperçus de captures de « Proposer une idée » libèrent leur mémoire** une fois la fenêtre fermée ou l’idée envoyée.
- **Un texte qui contient un « $ » s’affiche tel quel** dans les messages (« Tom $& Jerry », « Ca$$h ») au lieu d’être déformé.
- **Une coupure réseau pendant la lecture d’une réponse affiche le message d’erreur réseau traduit** au lieu du texte anglais du navigateur, et les erreurs d’activation des notifications push sont traduites.
- **Les erreurs de saisie refusées par le serveur sont traduites**, et une requête trop volumineuse reçoit une erreur 413 claire au lieu d’une erreur serveur.
- **L’anglais choisi reste appliqué aux messages d’erreur quand le navigateur bloque le stockage local.**
- **Une affiche TMDB en erreur n’est plus gardée un mois en cache** : seules les affiches bien reçues y entrent, et une affiche déjà affichée n’est plus retéléchargée à chaque affichage.
- **Couper le cache d’affiches du serveur ne vide plus toutes les affiches** : elles sont servies directement par TMDB.
- **Les préférences de notification refusent un type inconnu** au lieu de désactiver une autre préférence.
- **Le plan du site reste sous la limite de 50 000 adresses** acceptée par les moteurs de recherche.
- **La connexion avec Google fonctionne de nouveau pour un premier accès** : depuis la V1.4, toute première connexion par Google était refusée avec « l’adresse e-mail de ce compte n’est pas vérifiée », parce que le serveur cherchait la vérification de l’adresse au mauvais endroit de la réponse de Google ; seuls les comptes Google déjà liés depuis les paramètres passaient. Une adresse vérifiée par Google suffit désormais, comme prévu.
- **Un rappel de soirée ne repart plus quand le serveur est mis à jour** pendant la fenêtre du rappel : la nouvelle version reconnaît les rappels déjà envoyés par la précédente.
- **Les films gagnants quittent les listes « À voir » le soir même** : quand l’hôte ne clôturait pas la soirée, le film tiré au sort restait jusqu’à sept jours de trop dans la liste de chaque participant ; il en sort désormais à la passe de nuit qui suit la fin de la soirée.
- **La roue ne se ferme plus pendant qu’elle tourne** : Échap ou un appui à côté la fermaient en plein tirage, ce qui annonçait le gagnant avant la fin de l’animation. Elle reste ouverte jusqu’à son arrêt.
- **Un tirage ne peut plus désigner un film retiré au même instant** : si un participant retirait son film, ou quittait la soirée, pendant que l’hôte lançait la roue, le gagnant pouvait être ce film disparu, sans annonce. Le tirage est désormais refusé et se relance, ou le retrait est refusé si le tirage est passé avant.
- **Un réglage de soirée changé puis remis aussitôt est bien enregistré** : activer puis désactiver « Autoriser les séries TV » coup sur coup laissait l’option active sur le serveur alors que la feuille affichait « Enregistré ». Les modifications partent désormais une à une, comparées à la dernière version enregistrée.
- **Reprogrammer une soirée n’envoie plus qu’une notification** : chaque pause pendant la saisie de la nouvelle date prévenait les participants, et la case « Prévenir les participants du changement de date » disparaissait avant qu’on puisse la décocher. La date s’enregistre quand on quitte le champ ou qu’on ferme les réglages, et la case reste affichée jusque-là.
- **« Mes soirées » est à jour après un tirage, une inscription ou un changement de réglages** : la liste pouvait montrer l’ancien état pendant cinq minutes ; elle se recharge désormais à l’ouverture suivante.
- **L’historique de « Mes soirées » propose de réessayer quand il ne se charge pas** : un échec de chargement s’affichait comme une recherche sans résultat.
- **Renommer un template ne propose plus de l’écraser** : après le renommage d’un template non appliqué, la barre proposait « Mettre à jour », qui remplaçait ses réglages par ceux du formulaire.
- **Une soirée créée après 23 h 30 démarre le lendemain à minuit** : le formulaire proposait minuit le jour même, une heure déjà passée.
- **L’ajout au calendrier respecte l’heure de Paris** : sur un appareil réglé sur un autre fuseau, Google Agenda, Outlook et le fichier .ics décalaient la soirée d’une à six heures.
- **Une soirée hebdomadaire restée sans film ne fait plus sauter la semaine suivante** : tant qu’une soirée restait en suspens, la suivante n’était pas créée, puis la série repartait une semaine plus loin. L’occurrence suivante est créée dès la fin du créneau, film tiré ou non.
- **Une série mensuelle calée sur le 29, le 30 ou le 31 y revient après un mois plus court** : après février, une série du 31 restait bloquée au 28 pour de bon ; chaque occurrence retrouve désormais le jour choisi, ramené au dernier jour des mois qui ne l’ont pas.
- **La notification « Soirée en suspens » repart après un échec d’envoi** : quand le service de notifications de l’hôte était momentanément indisponible, elle n’était jamais renvoyée ; elle l’est à la passe suivante, sans doublon dans la boîte de réception.
- **Les notifications push reprennent d’elles-mêmes après un changement de clé du serveur** : un appareil abonné avant ce changement ne recevait plus rien alors que les réglages le disaient abonné. L’application le réabonne désormais sans rien demander.
- **Le thème d’une soirée est limité à 100 caractères**, emoji compris, avec un message clair au-delà ; le champ du thème s’arrête de lui-même avant la limite.
- **Le pseudo et la bio s’enregistrent tels que vous les avez tapés** : l’enregistrement automatique gardait la saisie d’une frappe plus tôt, « Alicia » devenait « Alici » et le champ se réécrivait avec, et basculer « Profil public » pendant l’enregistrement du pseudo remettait l’interrupteur dans sa position d’avant.
- **L’accueil ne montre plus les films du compte précédent** : après une suppression de compte, un changement de mot de passe ou une session expirée, Ma liste, les films vus par vos amis et les recommandations restaient affichés sur l’accueil déconnecté, et le compte suivant connecté dans le même onglet en héritait. Toute fin de session efface désormais ce que l’onglet gardait du compte.
- **« Se déconnecter » aboutit même quand la session a déjà pris fin** : le bouton répondait « Déconnexion impossible. » et l’application restait connectée, par exemple après avoir quitté la page Sécurité juste après un changement de mot de passe.
- **Une fenêtre ne se ferme plus sur un clic dans ses marges** : un clic dans la marge d’une confirmation ou du bandeau de consentement la fermait, et sélectionner du texte dans « Proposer une idée » en relâchant la souris hors de la fenêtre la fermait en perdant le brouillon. Seul un clic sur le fond assombri ferme désormais une fenêtre.
- **Un chargement raté ne passe plus pour une liste vide** : quand les notifications ou une liste d’abonnés ou d’abonnements ne se chargeaient pas, la page affichait une liste vide ; elle signale désormais l’échec et propose de réessayer, recherche d’utilisateurs comprise.
- **Ma liste s’affiche en entier au-delà de 500 films** : les films les plus anciens n’apparaissaient ni dans Ma liste ni sur le profil public, le compteur s’arrêtait à 500 et le bouton d’ajout les croyait absents.
- **« Charger la suite » ne répète plus une notification** : une notification arrivée pendant la lecture de la boîte décalait la page suivante, qui répétait la dernière notification déjà affichée.
- **Un film vu par vos abonnements n’apparaît plus qu’une fois** : un film regardé lors de deux soirées s’affichait deux fois ; il n’apparaît plus qu’une fois, à la date de la soirée la plus récente.
- **Les recommandations suivent une série quand vous venez d’en regarder une** : la rangée « Parce que vous avez aimé » partait d’un film sans rapport ou affichait une erreur ; elle propose désormais des séries proches.
- **La bande-annonce anglaise s’affiche quand il n’en existe pas en français** : ces films n’en montraient aucune ; la française reste préférée.
- **Les rubriques de l’accueil ne restent plus bloquées en erreur** : quand TMDB s’interrompait au milieu d’une réponse, une rubrique ou une affiche pouvait rester en échec jusqu’au redémarrage du serveur ; chaque appel est désormais borné.
- **Un film ajouté pendant une panne passagère de TMDB garde ses genres** : il restait sans genre pour de bon, absent des filtres et des statistiques ; les genres déjà connus par la recherche sont conservés.
- **L’import Letterboxd retrouve les films dont le titre est un nom de personne** : « Jackie » (2016) ramenait la filmographie de Jackie Chan et le film n’était ni ajouté ni proposé au choix. La recherche ne porte plus que sur les titres, titres exacts en tête.
- **Les très longues watchlists Letterboxd se synchronisent** : au-delà d’environ 1 100 films, chaque synchronisation échouait et rien n’était importé. Les films lus sont désormais importés, sans rien retirer de votre watchlist.
- **Un film renommé sur Letterboxd reste dans votre watchlist** : la synchronisation le retirait sans le rajouter ; il garde sa place et sa date d’ajout.
- **La pastille Letterboxd « à traiter » reste juste après un enregistrement du profil** : elle disparaissait à chaque modification du profil et restait affichée après avoir retiré Letterboxd.
- **Les notifications suivent votre nouveau handle** : après un changement de handle, les notifications reçues par les autres menaient toujours à l’ancien profil, et la suppression du compte ne les anonymisait plus.
- **Une connexion Google ou GitHub ne s’arrête plus sur une page d’erreur brute** : un double clic lors d’une première connexion, ou un échec pendant une liaison, affichait du JSON. La première connexion aboutit, et toute autre erreur ramène à la page de connexion ou aux Intégrations avec un message.
- **Un compte supprimé disparaît tout de suite des soirées qu’il avait rejointes** : son pseudo restait affiché jusqu’à une minute chez les participants qui avaient la soirée ouverte.
- **Une recherche de membres très longue ne provoque plus d’erreur** : seuls les 64 premiers caractères comptent désormais.
- **Une adresse de film, de participant ou de notification malformée répond « introuvable »** au lieu d’une erreur serveur.
- **Revenir à une version précédente de l’API ne casse plus aucune collection** : dix-huit types de documents, participants, votes et abonnements compris, faisaient échouer la version précédente dès qu’un champ leur était ajouté ; tous ignorent désormais les champs qu’ils ne connaissent pas.
- **Échap ne ferme plus que le menu ouvert, pas la fenêtre qui le contient** : dans les paramètres d’une soirée, Échap sur le sélecteur d’emoji fermait toute la feuille des paramètres. Il ne ferme plus que le sélecteur, comme les listes déroulantes, les bulles d’aide et le menu des cartes de film, et un clic ailleurs dans la feuille referme aussi le sélecteur. À l’inverse, Échap sur une liste déroulante fermée ferme bien la fenêtre qui la contient.
- **Les accents vert, orange et cyan se lisent en thème clair** : le texte blanc de leurs boutons et les liens teintés de ces couleurs passaient sous le contraste minimal recommandé, comme les messages de succès et d’avertissement ; ils sont foncés d’un ton. En sombre, le texte d’une option ou d’un bouton d’accent survolés et le contour des champs posés sur une carte gagnent aussi en contraste. Chaque couleur d’accent est désormais vérifiée sur les fonds où elle sert, en clair comme en sombre, avant toute livraison.
- **Les affiches ne disparaissent plus** : chaque affiche enregistrée dépendait d’une entrée de cache qui expirait au bout de trente jours, après quoi elle restait vide pour de bon. L’adresse d’une affiche porte désormais le chemin de l’image chez TMDB, et une migration répare les affiches déjà perdues.
- **Deux personnes qui portent le même nom peuvent rejoindre la même soirée** : la seconde prenait la place de la première, puis chacun de ses votes était refusé. Chaque participant est reconnu par son compte, et un nom déjà pris reçoit un suffixe.
- **Une connexion instable ne fait plus tomber la page d’une soirée** : un rafraîchissement raté remplaçait la page par un écran d’erreur, roue et recherche comprises. La page garde la dernière version reçue, le signale dans un bandeau et se remet à jour dès que le serveur répond ; en cas d’erreur, l’application patiente de plus en plus longtemps et respecte le délai demandé par le serveur, au lieu de relancer aussitôt.
- **Supprimer son compte n’échoue plus après deux minutes d’attente** quand deux comptes supprimés avaient participé à la même soirée, et le nom, l’identifiant et l’avatar d’un compte supprimé disparaissent aussi des notifications des autres.
- **La page d’accueil ne ralentit plus plusieurs fois par jour** : le catalogue est rechargé en arrière-plan avant d’expirer, et une réponse incomplète de TMDB ne remplace plus une sélection complète.
- **Les rappels de soirée se rattrapent** : un rappel dont l’envoi a échoué repart au passage suivant, une soirée déplacée retrouve ses rappels, la notification « Soirée en suspens » ne part plus en double, et une passe planifiée en échec le signale au lieu de répondre que tout va bien.
- **Après une mise à jour du site, un onglet resté ouvert se recharge de lui-même** au lieu de rester sur un écran qui ne charge plus.
- **Un double clic ou une connexion qui lâche ne créent plus deux soirées**, ne tirent plus un film gagnant de trop et n’envoient plus deux fois la même invitation ; une série qui porte le même numéro TMDB qu’un film déjà proposé peut être proposée à son tour.
- **La synchronisation Letterboxd ne reste plus bloquée une journée après un incident** : une panne de TMDB est signalée et la synchronisation retente dans l’heure. Un film vu lors d’une soirée ne revient plus dans la watchlist à la synchronisation suivante.
- **Les erreurs du serveur s’affichent en français** au lieu d’un libellé anglais ou d’un message vide.
- **Les statistiques de profil et la page d’une soirée lisent moins de données** : des index servent les statistiques, et la page d’une soirée ne charge plus des comptes que l’avatar et l’identifiant public.
- **La page technique ne promet plus une consultation hors ligne** que l’application n’offre pas : elle garde la coquille et la vitrine en cache, une soirée demande le réseau.
- **Les téléphones qui avaient gardé l’ancienne adresse retrouvent le site** : un navigateur qui avait visité `web.movie-picker.fr` avant le changement d’adresse y gardait un service worker que la redirection ne pouvait pas mettre à jour, et qui rouvrait l’ancienne application depuis son cache, sans connexion possible. L’ancienne adresse sert désormais un worker qui se retire de lui-même et envoie chaque fenêtre ouverte sur `www`, avec la page demandée ; et quand on arrive de l’ancienne adresse, ou de l’application installée depuis elle, le site le dit une fois et propose de réinstaller l’application, une application installée ne pouvant pas changer d’adresse toute seule.
- **Une panne de la base de recette ne bloque plus une mise en production** : la porte lit la version que la recette sert même quand sa base ne répond pas, au lieu de refuser sur le code d’erreur.
- **La production reprend exactement ce que la recette sert** : le digest de la révision en service, relu avec le commit dont elle a été construite, et non le dernier tag poussé, qu’une mise en recette échouée à la validation aurait pu laisser en avance.
- **Créer une soirée sans titre, sans date ou sans heure le dit sous le champ, en français**, au lieu de la bulle du navigateur qui pointait sur un champ caché derrière l’en-tête ; le champ fautif reçoit le focus et n’est plus masqué par la barre du haut. Une date déjà passée est signalée sous le champ sans bloquer. L’erreur de création s’affiche juste au-dessus du bouton, pas en haut du formulaire, et si la soirée est créée mais que ses options n’ont pas pu être enregistrées, la page de la soirée le dit au lieu de se taire.
- **Le lien de retour « Mes soirées », le sommaire « Options avancées » et « Plus de thèmes » répondent au doigt sur 44 px**, comme le reste de l’interface.

- **Sur un téléphone, « Mes soirées » ne se coupe plus en « Mes soir… » dans la barre du bas** : la barre dit « Soirées » et « Connexion », un mot chacun, et les cinq libellés tiennent sur une ligne même sur un écran de 320 px ou avec une taille de texte système agrandie.
- **Les rangées de films de l’accueil ne bougent plus de quelques pixels vers le haut quand on les fait défiler** : la ligne année, note, durée de chaque carte dépassait sa hauteur et donnait à la rangée un défilement vertical de 3 px.
- **L’historique des soirées se lit sur un téléphone** : le titre et le film gagnant prennent toute la largeur au lieu d’être coupés après cinq lettres, la date, les participants, les films et la couronne d’hôte passent en dessous, le récapitulatif tient sur trois colonnes, et la barre de recherche défile avec la page comme sur Ma liste.
- **Un film ajouté à Ma liste sans durée ni note les reçoit de TMDB au moment de l’ajout**, et ceux déjà ajoutés sans elles sont complétés au démarrage suivant : « Dans votre liste » sur l’accueil et la liste publique du profil lisent désormais la même ligne année, note, durée que Ma liste.
- **Les derniers films vus du profil lisent la note sur l’échelle du compte** (sur 5 ou sur 10), comme toutes les autres cartes.
- **Les notifications push n’ouvrent plus une connexion neuve à chaque envoi** : le serveur créait un client HTTP par notification et ne le libérait jamais, il passe désormais par un pool de connexions partagé.
- **Revenir à une version précédente de l’API ne perd plus de données** : une ancienne version qui réécrivait une soirée ou un compte effaçait les réglages qu’elle ne connaissait pas encore (gagnants multiples, récurrence, modèles de soirée). Elle ne touche plus qu’aux champs qu’elle connaît.
- **« Mes soirées » n’oublie plus les soirées créées au-delà de la deux-centième.**
- **Avec un accent vert, orange ou cyan, les liens et les textes en couleur restaient sous le seuil de lisibilité** en mode clair (3,3 à 3,7:1 au lieu des 4,5:1 requis). Le texte prend maintenant une teinte plus foncée que les boutons, pour chacun des huit accents.
- **Le bouton d’aide des champs avait perdu son arrondi et deux étiquettes de la page `/tech` leur petite taille**, deux jetons qui n’existaient pas ; une porte de qualité refuse désormais tout jeton fantôme.
- **Le retrait d’un gagnant journalisait l’identifiant reçu dans la requête** plutôt que celui du film réellement retiré de la soirée, la dernière alerte CodeQL ouverte du dépôt.
- **Les interrupteurs des paramètres de la soirée étaient inégalement espacés** : « Répéter cette soirée » collait à « Limiter les votes par participant ». Les champs du panneau suivent maintenant un pas unique.
- **Se déconnecter oublie vraiment la soirée en cours** : la page gardait les commandes de l’hôte et les votes du compte fermé, jusqu’à afficher « Retirer mon vote » à un visiteur anonyme sur un appareil partagé. La déconnexion vide le cache et les identités de participant retenues par l’onglet.
- **Une adresse de réglages inconnue** (`/settings/account`, un vieux favori) affichait une page vide en empilant `profil/profil/profil…` dans l’URL. Elle renvoie vers le profil.
- **Un film de la watchlist Letterboxd ne peut plus être pris pour une série** : « Come and See » (1985) arrivait comme série TMDB sans note. Le rapprochement automatique ne retient plus qu’un film ; à titre égal, l’année Letterboxd départage, ce qui réduit aussi la liste des titres à confirmer.
- **Les votes d’un participant restent les siens** : la liste des films d’une soirée renvoyait « mon vote » pour n’importe quel identifiant de participant, y compris à un visiteur anonyme. Le champ n’est rempli que pour le compte connecté.
- **Demander un nouveau mot de passe répond dans le même temps** qu’une adresse existe ou non, ce qui fermait une façon de deviner les comptes.
- **Détails de coquilles** : l’aide sous la date d’une soirée commençait par « aujourd’hui. », une soirée dans neuf ans se disait « dans 105 mois », un groupe de notifications proposait « Voir les 1 autres », la date de sortie d’un film s’affichait en `2021-09-15`, et le bloc « Rejoindre la soirée » tutoyait dans une application qui vouvoie. Les boutons « Ajouter » de la recherche de films portent maintenant le titre pour les lecteurs d’écran.

## [1.6.0] - 2026-09-12

### Added

- **Recherche d’utilisateurs** : un troisième onglet « Rechercher » dans la modale Abonnements / Abonnés trouve un compte par pseudo ou par handle, insensible à la casse et aux accents, la portion trouvée surlignée. Les profils privés en sont exclus, et les correspondances en début de pseudo passent devant les autres.
- **Soirée récurrente** : l’hôte fait se répéter une soirée au rythme hebdomadaire, bimensuel ou mensuel. L’occurrence suivante naît à la clôture de la précédente, avec la même configuration et une liste de films vide, une seule ouverte à la fois. Le groupe n’est pas reconduit : à l’hôte de repartager le lien. Une série laissée en plan est rattrapée à l’ouverture de « Mes soirées », et une série dormante au-delà de soixante intervalles s’arrête d’elle-même.
- **Le dépôt est préparé pour être lu de l’extérieur** : `CONTRIBUTING.md` dit que le projet est solo et qu’aucune PR externe ne sera fusionnée, `SECURITY.md` détourne les failles vers un canal privé plutôt qu’un ticket public, et `infra/README.md` documente les fichiers de configuration appliqués à la main. Les identifiants d’infrastructure qui traînaient dans la documentation, compte, distribution, bucket, certificat, projet, organisation, sont remplacés par des gabarits, avec la commande qui relève chaque valeur.
- **Sauvegarde quotidienne de la base de production** : le palier gratuit Atlas ne fournit aucun instantané, et rien ne sauvegardait la base. Un dump part chaque nuit vers un bucket Cloud Storage versionné, puis est relu depuis ce bucket et restauré dans une MongoDB jetable avant d’être publié, une archive qui échoue la restauration ne devient jamais la sauvegarde du jour.
- **Archive du build front à chaque déploiement** (30 jours) : l’hébergement ne conserve aucune version, un retour arrière ne demande plus de rejouer toute la chaîne de portes.
- Porte de qualité sur les workflows eux-mêmes (`actionlint`, `shellcheck`, `zizmor`), bloquante pour le déploiement : jusqu’ici la chaîne qui garde le code n’était gardée par rien.
- **Les pages publiques sont servies en HTML complet** : « Comment ça marche », « Soutenir » et le dossier technique sont rendus au moment du build, titre, description et données structurées compris. Un moteur d’indexation ou un aperçu de lien recevait jusqu’ici un document vide qu’il fallait exécuter pour lire ; il reçoit maintenant la page.
- **Modèles de soirée** : jusqu’à cinq configurations nommées par compte, enregistrées depuis la création d’une soirée comme depuis les paramètres d’une soirée existante, et réappliquées en un clic. Le modèle porte la configuration avancée seule, le titre et la date restent propres à chaque soirée, et le menu d’une soirée passée propose « Refaire cette soirée ».
- **Plusieurs films gagnants par soirée** : l’hôte règle le nombre de films gagnants jusqu’à dix, à la création comme en cours de soirée. Chaque tirage, roue ou choix manuel, ajoute un film au palmarès et l’exclut des suivants ; les gagnants comptent partout, historique, statistiques, partage et « Vos amis ont vu ». Le bouton de clôture disparaît, il ne servait plus à rien.
- **Limite de votes par participant** : l’hôte active un nombre de votes par personne dans les paramètres de la soirée, repris par les modèles et les soirées récurrentes. Le quota s’affiche au-dessus de la liste, les pouces des autres films se grisent une fois le quota consommé, et le serveur refuse le vote de trop.
- **Watchlist d’un autre compte** : la liste d’un compte se consulte depuis son profil public, sur une page calquée sur celle de ses films vus. Un réglage dédié, actif par défaut, permet de masquer la sienne ; le serveur répond alors 404 aux visiteurs et cache le compteur.
- **Les films d’une soirée se voient sans avoir rejoint** : un lien de soirée montre affiches, titres, scores et film gagnant à tout visiteur ; un clic sur un vote sans avoir rejoint ramène sur la carte de participation. Proposer, voter et marquer un film vu restent réservés aux participants.
- **Letterboxd depuis la carte d’un film en soirée** : le menu des trois points ouvre la page Letterboxd du film en un clic, sans passer par sa fiche.

### Fixed

- **Le site entier était ralenti par un mot** : une ligne du point d’entrée attendait la fin du démarrage avant de laisser le reste s’exécuter, ce qui retardait l’affichage sur onze pages sur treize. Le plus grand élément de chaque page apparaît de nouveau 3 à 5 points de performance plus tôt. Les deux pages épargnées étaient l’accueil et la connexion, les seules dont le contenu principal n’attendait pas l’application.
- **Un échec au démarrage laissait l’écran de lancement affiché indéfiniment.** Il est désormais retiré et l’erreur remontée, donc l’utilisateur voit l’application ou une erreur, plus un écran figé.
- **Le gagnant de la roue était annoncé avant qu’elle ne s’arrête** : la notification partait dès le lancement du tirage, pendant les sept secondes d’animation. Elle part maintenant quand le résultat est révélé, et une seule fois par tirage.
- **Les modales « Proposer une idée » et « Signaler un problème » débordaient de l’écran sur mobile**, ce qui rendait leur bouton d’envoi inatteignable avec des images jointes ou une police agrandie. Elles adoptent le gabarit des autres fenêtres du projet : en-tête et pied fixes, corps défilant.
- **La barre du bas mobile recouvrait les actions d’une soirée** quand le libellé « Nouvelle soirée » passait sur deux lignes : sa hauteur est désormais fixe, le libellé court sur mobile.
- **Un lien de soirée ouvert sans réseau restait sur son squelette de chargement** sans message : la page distingue maintenant la pause réseau du chargement et affiche l’erreur réseau existante.
- **PostHog ne se charge plus avant le consentement** : la bibliothèque s’amorçait au démarrage et posait déjà des identifiants dans le stockage local avant tout choix ; elle n’est chargée qu’après un consentement explicite.
- **Les captures jointes à une suggestion ne disparaissent plus de l’issue GitHub** : l’URL portait un jeton temporaire qui expirait en quelques minutes ; seul son chemin est conservé.
- **Le réglage « Watchlist visible sur mon profil » revenait à ON à chaque rechargement** alors que la liste était masquée : le serveur renvoie maintenant la visibilité réelle.

### Changed

- **Les pages qui demandent de se connecter s’affichent presque aussitôt** : un visiteur déconnecté qui ouvrait « Mes soirées », « Ma liste », ses notifications ou la création de soirée téléchargeait la page entière, une quarantaine de fichiers, avant de lire la phrase qui l’invitait à se connecter. L’invitation vient maintenant de l’ossature de l’application, et le code de la page n’est chargé qu’une fois la session confirmée.
- **Le premier affichage est plus rapide sur presque toutes les pages** : la feuille de style principale voyage avec le document au lieu d’être réclamée dans un second aller-retour, et les polices ne prennent plus la bande passante du code dont l’affichage dépend.
- **Les mentions légales et la politique de confidentialité sont servies en HTML complet**, comme les trois pages publiques déjà prérendues. Et chaque page prérendue emporte désormais ses styles, donc son contenu s’affiche directement dans sa mise en page finale au lieu d’apparaître brut puis de se réorganiser.
- **Le dossier technique et toute sa page sortent de l’angle mort de l’analyse statique** : environ 3 000 lignes de code de production en avaient été exclues pour tenir sous le plafond de lignes du plan gratuit, plafond qui disparaît avec le passage du dépôt en public.
- **Une pull request venue d’un fork ne déclenche plus aucun run** : les jobs d’entrée de la CI la sautent. Sans cette condition, un tel run échouerait de toute façon sur l’analyse SonarCloud, GitHub ne fournissant aucun secret à une PR externe, tout en dépensant des minutes de build.
- **La CI n’accepte plus qu’une action épinglée par empreinte** : le réglage était déjà la pratique du dépôt, il est maintenant imposé côté GitHub, donc une action référencée par tag est refusée au lieu de passer inaperçue.
- **La mise en production est devenue un geste manuel** : un push sur `master` joue les portes de qualité et s’arrête là, le déploiement se déclenche depuis GitHub Actions en choisissant sa cible (tout, front seul, API seule). Il refuse de partir sur un commit dont la CI n’est pas verte, et un garde-fou final vérifie que chaque cible demandée est réellement en ligne. Motif : les minutes de build d’un dépôt privé sont facturées, et rejouer le chemin de déploiement à chaque commit en consommait la moitié pour des livraisons qui, en pratique, se groupent. Contrepartie assumée : la production est en retard sur `master` entre deux déclenchements.
- La porte de performance Lighthouse est passée sur le chemin du déploiement, avec ses seuils inchangés : elle bloque toujours la mise en ligne du front, mais ne pèse plus sur chaque commit. Une régression de performance se voit donc au déploiement et non plus au push.
- **Déploiement API validé avant exposition** : chaque révision est déployée sans trafic, éprouvée sur son URL taguée, et n’est promue qu’une fois ses sondes vertes. Une révision défaillante n’atteint plus aucun utilisateur, là où le trafic basculait auparavant avant toute vérification.
- L’image de l’API est déployée par digest et non plus par tag : la révision en production désigne exactement les octets scannés par Trivy.
- Les vérifications de fin de déploiement couvrent aussi les domaines publics de l’API et du front, et non plus seulement les URL internes.
- **Démarrage de la page d’accueil deux fois plus rapide** : son titre est désormais peint dès le HTML initial au lieu d’attendre le montage de React. Le plus grand élément de la page s’affiche en 2,3 s au lieu de 4,2 s (score Lighthouse 80 puis 95, médiane de 5 passages), ce qui remet la porte de performance au vert et débloque le déploiement du front.
- Le front ne charge plus que la langue affichée : la langue inactive, environ 93 Ko, quitte le chemin de démarrage.
- Les icônes sont regroupées en un seul fichier au lieu d’une quarantaine : autant d’allers-retours réseau en moins avant le premier rendu.
- `<html lang>` porte la langue réelle du visiteur dès la première peinture, au lieu d’être corrigé après le montage de React.
- **Le bouton de partage d’une soirée reste une icône seule** sur toutes les largeurs, son libellé survivant comme nom accessible et infobulle.
- **Les chiffres du dossier technique sont de nouveau mesurés à chaque build** : le script qui les relève échouait en silence depuis le 2026-09-10 et republiait les nombres du 2026-09-09 ; il lit maintenant les deux workflows et fait échouer le build plutôt que de conserver des chiffres périmés. Le dossier annonce la V1.6 livrée, les deux jobs du planificateur, les sondes et alertes Cloud Monitoring, les pages pré-rendues et les six procédures outillées.

### Security

- **`js-yaml` remonté en 4.3.2** : la version tirée par l’outillage de génération des types OpenAPI était vulnérable à une consommation de processeur non bornée. Dépendance de développement uniquement, donc jamais servie aux utilisateurs. Bornée au `4.x` : la contrainte ouverte résolvait un `5.4.1` majeur sur un outil qui garde le contrat d’API.

## [1.5.0] - 2026-09-07

### Added

- **Page d’accueil d’exploration** : la racine `/` propose des films à tout le monde, connecté ou non, en huit rangées ordonnées du plus personnel au plus exploratoire. Une entrée « Explorer » ouvre la page depuis la nav et depuis la barre du bas mobile.
- **Recherche en tête d’accueil** : un champ de recherche et trois exemples cliquables, sans compte requis.
- **Rangées personnelles** : votre liste triée par note, des recommandations tirées du dernier film vu en soirée, et ce qu’ont vu les personnes que vous suivez.
- **Ce soir en streaming** : Netflix, Prime Video, Disney+, Canal+ et Apple TV+, avec bascule d’une plateforme à l’autre.
- **Cent vingt sagas** : les grandes franchises réunies, chacune avec sa page, et une barre de recherche et de tri sur la page qui les liste.
- **Dix sélections thématiques** : frissons, comédies françaises, années 80 à 2000, braquages, pépites A24, moins de 90 minutes, indétrônables, en famille.
- **Classement communautaire** : les films que les soirées proposent le plus souvent, un film y entrant à partir de deux soirées distinctes.
- **Nouvelle landing page** : neuf sections, l’interface du produit reconstruite en CSS et une roue de tirage réellement jouable depuis la page.
- Pages listes complètes derrière chaque rangée, avec filtres par genre et par type, tri et recherche.
- Composant partagé `SearchField`, extrait de la barre d’outils des listes et réutilisé par la recherche d’accueil.
- Endpoints `GET /movies/showcase`, `GET /movies/collections`, `GET /users/me/watched-movies` et `GET /users/me/following-watched-movies`, avec cache mémoire de six heures par section.
- Contexte `.on-dark` dans le design system : une bande sombre redéfinit les jetons de thème pour ses descendants, si bien que `Button`, `Card`, `Chip` et `Avatar` s’y posent sans classe locale.
- Taille `lg` sur `Button` et `buttonClass`, pour les appels à l’action de page d’accueil.
- Test de parité des clés d’internationalisation : une clé française sans équivalent anglais fait désormais échouer la suite.

### Changed

- La racine `/` sert la page d’exploration ; la présentation du produit vit sur `/decouvrir`, annoncée dans le sitemap.
- Les listes de films et les profils affichent la note et la durée, comme Ma liste.
- Les rangées d’onglets signalent leur débordement par un dégradé et ramènent l’onglet actif dans le champ de vision.
- Les recommandations d’accueil passent par un endpoint authentifié plutôt que par le profil public : un compte au profil privé garde sa rangée.
- Sur mobile, le titre d’une rangée tient sur une ligne et le lien « voir tout » descend sous lui, aligné à droite, quand la place manque.
- La roue de tirage s’adapte enfin à la largeur de son conteneur au lieu d’être figée à 460 pixels.
- Les pastilles `Chip` de ton primaire passent sur le bleu de texte, mieux contrasté que le bleu de fond en thème clair comme en thème sombre.

### Fixed

- La fiche film ouverte depuis un carrousel d’accueil affiche son affiche et son année.
- Le service worker de développement ne s’enregistre plus par défaut : un worker obsolète interceptait `/api/v1/*` sur `localhost` et vidait toutes les sections sans le moindre message d’erreur. Il revient avec `VITE_DEV_SERVICE_WORKER=true`.
- La rangée « Vos amis ont vu » exclut les profils passés en privé.

## [1.4.1] - 2026-09-04

### Added

- **Navigation ouverte aux visiteurs sans compte** : la nav, le pied de page et cinq pages (Mes soirées, Nouvelle soirée, Ma liste, Notifications, Paramètres) sont désormais accessibles sans compte, avec un état déconnecté dédié par page et un appel à l’action vers la connexion ou l’inscription.
- **Pièces jointes sur « Proposer une idée »** : jusqu’à 4 images (bouton, glisser-déposer ou collage) jointes à une suggestion de feature ou de bug.
- **Resservir un film déjà vu** : proposer un film de son historique vers une soirée en cours, sans le rechercher.
- **Alerte de date changée** : quand l’hôte reprogramme une soirée, les participants reçoivent une notification push et un message in-app.

### Changed

- La racine `/` redirige désormais vers Mes soirées ; la landing publique déménage sur `/decouvrir`, qui devient la page indexable de présentation du produit (FR / EN).
- **Mes soirées repensée** : onglets Actives et Historique, bloc « À traiter » pour les soirées en suspens, cartes adaptées au mobile.
- **Historique fouillable** : recherche, tris (date, titre, films, participants) et filtre sur les soirées restées sans film choisi.
- **Mon compte devient Paramètres** : cinq rubriques (Profil, Préférences, Notifications, Intégrations, Compte et sécurité), enregistrement automatique.
- **Panneau de soirée revu** : enregistrement en direct, erreurs par champ, mode de roue et séries TV dès la création ; jusqu’à 15 films par personne et 300 participants.
- **Liste de films** : vue liste en plus de la grille, date de sortie, indicateur Ma liste, plateformes redessinées, fiche film en un geste.
- **Partage unifié** : une seule fenêtre pour le lien, le QR code et l’invitation des abonnements, sur la soirée comme sur le profil.
- Premier affichage plus rapide : le chunk App et sa CSS sont préchargés en parallèle de l’entrée.

### Fixed

- Contraste du libellé actif de la navigation mobile et de l’option de thème sélectionnée en mode sombre (ratio AA).
- Navigateurs intégrés (Snapchat, etc.) : un bandeau propose d’ouvrir Movie Picker dans Safari ou Chrome, au lieu de perdre la session.
- Pseudo et identifiant public exclus des événements d’analytics.

## [1.4.0] - 2026-08-25

### Added

- **Watchlist personnelle** : liste de films « à voir » par utilisateur, alimentée depuis la recherche TMDB, avec proposition rapide d’un film de la watchlist directement dans une soirée.
- **Intégration Letterboxd** : synchronisation bidirectionnelle de la watchlist à partir du pseudo Letterboxd, rafraîchie automatiquement (plafonnée à une fois par jour côté serveur) avec un écran de revue des correspondances à l’import.
- **Sélection manuelle du film gagnant** : alternative au tirage par la roue, l’hôte bascule en « choix manuel » et désigne lui-même le gagnant, avec la même animation de révélation et un badge « Choisi par l’hôte ».
- **Exclusion d’un film de la roue** : l’hôte écarte un film du tirage sans le retirer de la liste ; réversible à tout moment, y compris après un tirage.
- **Flamme streak de soirées** : compteur de semaines consécutives de participation à une soirée avec tirage, affiché sur le profil public, mis en avant sur la carte de profil.
- **Connexion sociale (OAuth)** : connexion et inscription via Google ou GitHub, avec une section « Connexions » sur la page Compte pour lier ou délier un fournisseur.
- **Système de dons** : page publique « Soutenir Movie Picker » exposant les frais réels du service, renvoyant vers Ko-fi, avec un badge « Soutien » décoratif sur le profil public des donateurs.
- **Modale de nouveautés** : à la première visite suivant une mise à jour, une modale résume ce qui a changé dans la version ; affichée une seule fois par version connectée, consultable ensuite à la demande depuis le pied de page.
- **Bouton « Proposer une idée »** : depuis le pied de page ou le menu compte, titre + description ; la soumission crée une GitHub Issue côté serveur.
- **Bouton d’installation PWA** : « Installer l’app » dans le pied de page et le menu compte ; prompt natif Chrome/Edge/Android, guide iOS et navigateurs in-app.

## [1.3.2] - 2026-07-25

### Added

- Lien **« Signaler un problème »** en pied de page : ouvre un message pré-rempli (description, étapes, comportement attendu et observé) avec le contexte technique (page, version, navigateur).
- Sonde de disponibilité applicative **`GET /health/ready`** : vérifie la joignabilité de MongoDB, renvoie 503 si la base est injoignable, et expose la version déployée.
- **Supervision de production** : trois sondes de disponibilité (API, readiness, front) interrogées depuis trois continents, cinq politiques d’alerte (indisponibilité, base injoignable, erreurs serveur, latence dégradée) notifiées par e-mail, tableau de bord d’exploitation, et alertes Sentry sur les régressions et les rafales d’erreurs.
- Vérification de la readiness dans le **smoke test de déploiement** : une révision dont la base est injoignable fait échouer sa propre mise en production.
- **Monitoring d’erreurs Sentry** sur le front (React) et l’API (.NET), en production uniquement, avec une catégorie « surveillance des erreurs » dans les préférences de confidentialité.
- **SEO global** : métadonnées par page, image Open Graph, données structurées JSON-LD et sitemap dynamique des profils publics.
- QR code de partage sur le profil public.
- Filtre de durée de film dans la recherche d’ajout (10 min ou moins à 3h et plus).
- Réglage de compte pour l’échelle de notes TMDB (affichage sur 5 ou sur 10).
- Nouveau logo (clap incliné, fond sombre) et icônes PWA régénérées.
- Version de l’application affichée dans le pied de page.

### Changed

- Portes de qualité CI désormais **bloquantes** (Quality Gate SonarCloud, Lighthouse, E2E Playwright) : un échec fait échouer le pipeline et bloque le déploiement.
- Réduction de la duplication de code : factorisation des handlers d’action sur un film (vote, « déjà vu », note de pitch, suppression), fermeture des modales mutualisée (`useModalDialog`), pied de carte film partagé entre les vues grille et liste.
- Optimisations Lighthouse : accessibilité 100/100, CLS éliminé, bundle réduit de 83 %.
- Immersion PWA Android (theme-color dynamique, safe-area) et alignements optiques (logo, pseudo/avatar).
- Cartes film : streaming affiché uniquement par abonnement, location et achat regroupés en pastilles compactes.

### Removed

- Barre de couleur du thème sur la page de détail d’une soirée.

### Fixed

- **Sessions non persistées en production** : les utilisateurs étaient déconnectés à la fermeture du navigateur, sans qu’aucun code n’ait changé. Deux causes cumulées, l’expiration au bout de 90 jours de la clé de protection des données (générée sans durée explicite, puis régénérée en éphémère à chaque démarrage à froid) et un configurateur de cookie enregistré sur une interface que la fabrique d’options ne consomme pas, donc inopérant depuis l’origine. Les clés sont désormais persistées en base et partagées entre instances et révisions, le configurateur est enregistré sur la bonne interface, la durée de session est unifiée à 30 jours glissants et un test de non-régression vérifie que la configuration s’applique réellement. Une reconnexion unique a été nécessaire au déploiement.
- Résolution des 7 signalements SonarCloud restants (règle CA1861 : tableaux constants hissés en `static readonly`).
- CSRF : les deux endpoints de lancement/clôture de la roue exigent désormais un corps JSON, alignés sur le reste de l’API.
- Accessibilité : l’animation de la roue respecte `prefers-reduced-motion` (affiche le résultat directement si la préférence système est active).
- Images cassées en production : la CSP bloquait les posters et les avatars par défaut (`img-src` incomplet).
- Cookie de session passé en `SameSite=Lax` en production.
- Bandes-annonces cassées, contraste des actions de carte film en thème clair, modale sur mobile.
- Année de film absente désormais acceptée à l’ajout ; QR code et copie du lien regroupés.
- Le skip transitif du pipeline empêchait `deploy-api` et `deploy-front` de s’exécuter.
- Envoi d’e-mails de production rebranché (`RESEND_API_KEY`, `EMAIL_PROVIDER=resend`).

### Security

- Montée de **react-router 7.18.1 vers 8.3.0** (paquet unifié `react-router`), corrigeant `GHSA-qwww-vcr4-c8h2` (contournement CSRF en mode RSC). L’API de routage utilisée est inchangée.
- Résolution des 8 alertes Dependabot ouvertes (6 hautes, 2 basses) : `fast-uri`, `shell-quote`, `brace-expansion`, `dompurify`, `linkify-it`, `js-yaml`.
- Remplacement de `pnpm audit` par Trivy sur `pnpm-lock.yaml`, le service d’audit npm ayant été retiré le 2026-07-15 ; l’audit ne scannait plus aucun fichier depuis son introduction.
- Déblocage du pipeline : CVE de l’image Docker de base et version de Java obsolète pour le scanner Sonar.

## [1.3.1] - 2026-07-08

### Added

- Content-Security-Policy (CSP) sur le front SPA.
- Repli sur les initiales pour l’avatar quand aucun avatar n’est choisi.

### Changed

- Refonte du pipeline CI/CD : filtrage par chemins, découpage du lint, mise en cache, images taguées par digest (temps de CI réduit de plus de moitié).
- Analyse SonarCloud basculée en mode CI (couverture ingérée, quality gate informatif).
- Refonte des cartes film : affiche immersive en grille, vue liste, modale dédiée aux plateformes de streaming.

### Removed

- Configuration de dev « mobile-web » obsolète (le prototype mobile est archivé).

### Security

- Scans de sécurité étendus en CI : dépendances NuGet vulnérables, Trivy (image Docker), Gitleaks (secrets).
- Durcissement de la sécurité applicative : validation SSRF sur la récupération des affiches TMDB, sandbox de l’iframe bande-annonce, assainissement des URLs (Security Rating SonarCloud A).

### Fixed

- Résorption de la dette technique (élimination des warnings SonarCloud .NET et TS/CSS, déduplication).
- Comblement des lacunes de tests (front, API, E2E) et relèvement des seuils de couverture front.

## [1.3.0] - 2026-06-19

### Added

- Roue de tirage repensée en canvas, avec animation de confettis.
- Recherche avancée de films : note minimale, langue originale, décennie, disponibilité.
- Tri de la liste de films (votes, note TMDB, durée, ordre d’ajout).
- Affichage de la location et de l’achat (VOD) sur la fiche film.
- États vides (empty states) harmonisés sur les écrans sans contenu.
- Export calendrier `.ics` (Google / Outlook / Apple) pour les soirées à venir.
- Infobulles (tooltips) accessibles et réutilisables.

### Changed

- Refonte de la navigation : entrée « Nouvelle soirée » dans la barre, menu utilisateur, retrait du bouton flottant.

### Security

- Correctifs de vulnérabilités dans les dépendances (undici, esbuild, ws).

## [1.2.0] - 2026-06-11

### Added

- Profil public léger : handle `/u/:handle`, bio, visibilité (public par défaut, profil privé en 404).
- Statistiques utilisateur sur le profil public.
- Suivi (follow) léger entre utilisateurs.
- Notifications in-app (7 types) avec cloche d’inbox.
- Invitations in-app : l’hôte invite ses follows depuis la soirée.
- Historique de recherche de films (local, par utilisateur).
- Analytics produit (PostHog) et bandeau de consentement (CMP).
- Accessibilité étendue : lien d’évitement, focus-visible global, couverture axe sur 9 vues.
- Suppression de compte et export des données personnelles (RGPD).
- Note de pitch sur les propositions de film.
- Pages d’erreur dédiées (404, 500).
- Personnalisation de la couleur d’accent des soirées (palette étendue).

### Changed

- Migration complète des tokens du design system.
- Isolation des bases de données dev / prod avec garde-fou anti-base-prod en environnement Development.
- PWA : ajout d’un splash screen et d’une bannière de mise à jour du service worker.

### Removed

- Mode invité : un compte est désormais obligatoire pour rejoindre une soirée.

### Security

- Correction d’une faille IDOR sur les actions de film (vote, déjà vu, note, suppression, ajout).
- Résorption de vulnérabilités SonarCloud (Security Rating de C à A) et durcissement du pipeline CI (SHA-pin, secrets en variables d’environnement).

## [1.1.0] - 2026-05-25

### Added

- Progressive Web App : manifest, icônes, service worker (Workbox).
- Notifications push (VAPID) : 5 déclencheurs (rejoindre la soirée, ajout de film, tirage, suppression, rappels 1h/24h avant l’événement).
- Séries TV, bandes-annonces TMDB, liens externes et deep links vers les plateformes de streaming.
- Sélecteur d’avatar (DiceBear Bottts, thème cinéma, 18+ options).

## [1.0.0] - 2026-05-19

Première version de production complète.

### Added

- Comptes utilisateurs : inscription, connexion, mot de passe oublié par e-mail.
- Création de soirée, lien de partage (+ QR code), configuration par l’hôte (thème, expiration, limite de propositions, type de roue).
- Proposition de films (recherche TMDB), vote, marqueur « déjà vu » (avec décompte des autres participants), roue de tirage.
- Fournisseurs de visionnage (watch providers), aperçus Open Graph, internationalisation (FR / EN).
- Landing page publique ; mode sombre / clair ; mise à jour en direct des films et votes ; rappel in-app avant le début de soirée.
- Suppression d’un événement et expulsion d’un participant par l’hôte.

### Changed

- Migration de la stack back-end de Node / Express vers ASP.NET Core (.NET).

### Security

- Rate limiting par endpoint, CORS strict avec allowlist, en-têtes de sécurité, secrets gérés hors dépôt.

## [0.1.0] - 2026-02-27

### Added

- Prototype initial (MVP) : création de soirée, proposition de films (recherche TMDB), vote, roue de tirage, front React, API Node / Express.

[Non publié]: https://github.com/Affy657/Movie-Picker/compare/v1.94.7...HEAD
[1.94.7]: https://github.com/Affy657/Movie-Picker/compare/v1.94.6...v1.94.7
[1.94.6]: https://github.com/Affy657/Movie-Picker/compare/v1.94.5...v1.94.6
[1.94.5]: https://github.com/Affy657/Movie-Picker/compare/v1.94.4...v1.94.5
[1.94.4]: https://github.com/Affy657/Movie-Picker/compare/v1.94.3...v1.94.4
[1.94.3]: https://github.com/Affy657/Movie-Picker/compare/v1.94.2...v1.94.3
[1.94.2]: https://github.com/Affy657/Movie-Picker/compare/v1.94.1...v1.94.2
[1.94.1]: https://github.com/Affy657/Movie-Picker/compare/v1.94.0...v1.94.1
[1.94.0]: https://github.com/Affy657/Movie-Picker/compare/v1.93.1...v1.94.0
[1.93.1]: https://github.com/Affy657/Movie-Picker/compare/v1.93.0...v1.93.1
[1.93.0]: https://github.com/Affy657/Movie-Picker/compare/v1.92.1...v1.93.0
[1.92.1]: https://github.com/Affy657/Movie-Picker/compare/v1.92.0...v1.92.1
[1.92.0]: https://github.com/Affy657/Movie-Picker/compare/v1.91.3...v1.92.0
[1.91.3]: https://github.com/Affy657/Movie-Picker/compare/v1.91.2...v1.91.3
[1.91.2]: https://github.com/Affy657/Movie-Picker/compare/v1.91.1...v1.91.2
[1.91.1]: https://github.com/Affy657/Movie-Picker/compare/v1.91.0...v1.91.1
[1.91.0]: https://github.com/Affy657/Movie-Picker/compare/v1.90.3...v1.91.0
[1.90.3]: https://github.com/Affy657/Movie-Picker/compare/v1.90.2...v1.90.3
[1.90.2]: https://github.com/Affy657/Movie-Picker/compare/v1.90.1...v1.90.2
[1.90.1]: https://github.com/Affy657/Movie-Picker/compare/v1.90.0...v1.90.1
[1.90.0]: https://github.com/Affy657/Movie-Picker/compare/v1.89.0...v1.90.0
[1.89.0]: https://github.com/Affy657/Movie-Picker/compare/v1.88.0...v1.89.0
[1.88.0]: https://github.com/Affy657/Movie-Picker/compare/v1.87.0...v1.88.0
[1.87.0]: https://github.com/Affy657/Movie-Picker/compare/v1.86.2...v1.87.0
[1.86.2]: https://github.com/Affy657/Movie-Picker/compare/v1.86.1...v1.86.2
[1.86.1]: https://github.com/Affy657/Movie-Picker/compare/v1.86.0...v1.86.1
[1.86.0]: https://github.com/Affy657/Movie-Picker/compare/v1.85.4...v1.86.0
[1.85.4]: https://github.com/Affy657/Movie-Picker/compare/v1.85.3...v1.85.4
[1.85.3]: https://github.com/Affy657/Movie-Picker/compare/v1.85.2...v1.85.3
[1.85.2]: https://github.com/Affy657/Movie-Picker/compare/v1.85.1...v1.85.2
[1.85.1]: https://github.com/Affy657/Movie-Picker/compare/v1.85.0...v1.85.1
[1.85.0]: https://github.com/Affy657/Movie-Picker/compare/v1.84.3...v1.85.0
[1.84.3]: https://github.com/Affy657/Movie-Picker/compare/v1.84.2...v1.84.3
[1.84.2]: https://github.com/Affy657/Movie-Picker/compare/v1.84.1...v1.84.2
[1.84.1]: https://github.com/Affy657/Movie-Picker/compare/v1.84.0...v1.84.1
[1.84.0]: https://github.com/Affy657/Movie-Picker/compare/v1.83.1...v1.84.0
[1.83.1]: https://github.com/Affy657/Movie-Picker/compare/v1.83.0...v1.83.1
[1.83.0]: https://github.com/Affy657/Movie-Picker/compare/v1.82.0...v1.83.0
[1.82.0]: https://github.com/Affy657/Movie-Picker/compare/v1.81.5...v1.82.0
[1.81.5]: https://github.com/Affy657/Movie-Picker/compare/v1.81.4...v1.81.5
[1.81.4]: https://github.com/Affy657/Movie-Picker/compare/v1.81.3...v1.81.4
[1.81.3]: https://github.com/Affy657/Movie-Picker/compare/v1.81.2...v1.81.3
[1.81.2]: https://github.com/Affy657/Movie-Picker/compare/v1.81.1...v1.81.2
[1.81.1]: https://github.com/Affy657/Movie-Picker/compare/v1.81.0...v1.81.1
[1.81.0]: https://github.com/Affy657/Movie-Picker/compare/v1.80.0...v1.81.0
[1.80.0]: https://github.com/Affy657/Movie-Picker/compare/v1.79.0...v1.80.0
[1.79.0]: https://github.com/Affy657/Movie-Picker/compare/v1.78.0...v1.79.0
[1.78.0]: https://github.com/Affy657/Movie-Picker/compare/v1.77.0...v1.78.0
[1.77.0]: https://github.com/Affy657/Movie-Picker/compare/v1.76.1...v1.77.0
[1.76.1]: https://github.com/Affy657/Movie-Picker/compare/v1.76.0...v1.76.1
[1.76.0]: https://github.com/Affy657/Movie-Picker/compare/v1.75.1...v1.76.0
[1.75.1]: https://github.com/Affy657/Movie-Picker/compare/v1.75.0...v1.75.1
[1.75.0]: https://github.com/Affy657/Movie-Picker/compare/v1.74.2...v1.75.0
[1.74.2]: https://github.com/Affy657/Movie-Picker/compare/v1.74.1...v1.74.2
[1.74.1]: https://github.com/Affy657/Movie-Picker/compare/v1.74.0...v1.74.1
[1.74.0]: https://github.com/Affy657/Movie-Picker/compare/v1.73.0...v1.74.0
[1.73.0]: https://github.com/Affy657/Movie-Picker/compare/v1.72.0...v1.73.0
[1.72.0]: https://github.com/Affy657/Movie-Picker/compare/v1.71.0...v1.72.0
[1.71.0]: https://github.com/Affy657/Movie-Picker/compare/v1.70.0...v1.71.0
[1.70.0]: https://github.com/Affy657/Movie-Picker/compare/v1.69.4...v1.70.0
[1.69.4]: https://github.com/Affy657/Movie-Picker/compare/v1.69.3...v1.69.4
[1.69.3]: https://github.com/Affy657/Movie-Picker/compare/v1.69.2...v1.69.3
[1.69.2]: https://github.com/Affy657/Movie-Picker/compare/v1.69.1...v1.69.2
[1.69.1]: https://github.com/Affy657/Movie-Picker/compare/v1.69.0...v1.69.1
[1.69.0]: https://github.com/Affy657/Movie-Picker/compare/v1.68.0...v1.69.0
[1.68.0]: https://github.com/Affy657/Movie-Picker/compare/v1.67.4...v1.68.0
[1.67.4]: https://github.com/Affy657/Movie-Picker/compare/v1.67.3...v1.67.4
[1.67.3]: https://github.com/Affy657/Movie-Picker/compare/v1.67.2...v1.67.3
[1.67.2]: https://github.com/Affy657/Movie-Picker/compare/v1.67.1...v1.67.2
[1.67.1]: https://github.com/Affy657/Movie-Picker/compare/v1.67.0...v1.67.1
[1.67.0]: https://github.com/Affy657/Movie-Picker/compare/v1.66.2...v1.67.0
[1.66.2]: https://github.com/Affy657/Movie-Picker/compare/v1.66.1...v1.66.2
[1.66.1]: https://github.com/Affy657/Movie-Picker/compare/v1.66.0...v1.66.1
[1.66.0]: https://github.com/Affy657/Movie-Picker/compare/v1.65.3...v1.66.0
[1.65.3]: https://github.com/Affy657/Movie-Picker/compare/v1.65.2...v1.65.3
[1.65.2]: https://github.com/Affy657/Movie-Picker/compare/v1.65.1...v1.65.2
[1.65.1]: https://github.com/Affy657/Movie-Picker/compare/v1.65.0...v1.65.1
[1.65.0]: https://github.com/Affy657/Movie-Picker/compare/v1.64.3...v1.65.0
[1.64.3]: https://github.com/Affy657/Movie-Picker/compare/v1.64.2...v1.64.3
[1.64.2]: https://github.com/Affy657/Movie-Picker/compare/v1.64.1...v1.64.2
[1.64.1]: https://github.com/Affy657/Movie-Picker/compare/v1.64.0...v1.64.1
[1.64.0]: https://github.com/Affy657/Movie-Picker/compare/v1.63.0...v1.64.0
[1.63.0]: https://github.com/Affy657/Movie-Picker/compare/v1.62.4...v1.63.0
[1.62.4]: https://github.com/Affy657/Movie-Picker/compare/v1.62.3...v1.62.4
[1.62.3]: https://github.com/Affy657/Movie-Picker/compare/v1.62.2...v1.62.3
[1.62.2]: https://github.com/Affy657/Movie-Picker/compare/v1.62.1...v1.62.2
[1.62.1]: https://github.com/Affy657/Movie-Picker/compare/v1.62.0...v1.62.1
[1.62.0]: https://github.com/Affy657/Movie-Picker/compare/v1.61.0...v1.62.0
[1.61.0]: https://github.com/Affy657/Movie-Picker/compare/v1.60.0...v1.61.0
[1.60.0]: https://github.com/Affy657/Movie-Picker/compare/v1.59.1...v1.60.0
[1.59.1]: https://github.com/Affy657/Movie-Picker/compare/v1.59.0...v1.59.1
[1.59.0]: https://github.com/Affy657/Movie-Picker/compare/v1.58.0...v1.59.0
[1.58.0]: https://github.com/Affy657/Movie-Picker/compare/v1.57.0...v1.58.0
[1.57.0]: https://github.com/Affy657/Movie-Picker/compare/v1.56.1...v1.57.0
[1.56.1]: https://github.com/Affy657/Movie-Picker/compare/v1.56.0...v1.56.1
[1.56.0]: https://github.com/Affy657/Movie-Picker/compare/v1.55.0...v1.56.0
[1.55.0]: https://github.com/Affy657/Movie-Picker/compare/v1.54.1...v1.55.0
[1.54.1]: https://github.com/Affy657/Movie-Picker/compare/v1.54.0...v1.54.1
[1.54.0]: https://github.com/Affy657/Movie-Picker/compare/v1.53.1...v1.54.0
[1.53.1]: https://github.com/Affy657/Movie-Picker/compare/v1.53.0...v1.53.1
[1.53.0]: https://github.com/Affy657/Movie-Picker/compare/v1.52.0...v1.53.0
[1.52.0]: https://github.com/Affy657/Movie-Picker/compare/v1.51.2...v1.52.0
[1.51.2]: https://github.com/Affy657/Movie-Picker/compare/v1.51.1...v1.51.2
[1.51.1]: https://github.com/Affy657/Movie-Picker/compare/v1.51.0...v1.51.1
[1.51.0]: https://github.com/Affy657/Movie-Picker/compare/v1.50.1...v1.51.0
[1.50.1]: https://github.com/Affy657/Movie-Picker/compare/v1.50.0...v1.50.1
[1.50.0]: https://github.com/Affy657/Movie-Picker/compare/v1.49.0...v1.50.0
[1.49.0]: https://github.com/Affy657/Movie-Picker/compare/v1.48.1...v1.49.0
[1.48.1]: https://github.com/Affy657/Movie-Picker/compare/v1.48.0...v1.48.1
[1.48.0]: https://github.com/Affy657/Movie-Picker/compare/v1.47.0...v1.48.0
[1.47.0]: https://github.com/Affy657/Movie-Picker/compare/v1.46.0...v1.47.0
[1.46.0]: https://github.com/Affy657/Movie-Picker/compare/v1.45.0...v1.46.0
[1.45.0]: https://github.com/Affy657/Movie-Picker/compare/v1.44.1...v1.45.0
[1.44.1]: https://github.com/Affy657/Movie-Picker/compare/v1.44.0...v1.44.1
[1.44.0]: https://github.com/Affy657/Movie-Picker/compare/v1.43.0...v1.44.0
[1.43.0]: https://github.com/Affy657/Movie-Picker/compare/v1.42.0...v1.43.0
[1.42.0]: https://github.com/Affy657/Movie-Picker/compare/v1.41.1...v1.42.0
[1.41.1]: https://github.com/Affy657/Movie-Picker/compare/v1.41.0...v1.41.1
[1.41.0]: https://github.com/Affy657/Movie-Picker/compare/v1.40.0...v1.41.0
[1.40.0]: https://github.com/Affy657/Movie-Picker/compare/v1.39.0...v1.40.0
[1.39.0]: https://github.com/Affy657/Movie-Picker/compare/v1.38.0...v1.39.0
[1.38.0]: https://github.com/Affy657/Movie-Picker/compare/v1.37.0...v1.38.0
[1.37.0]: https://github.com/Affy657/Movie-Picker/compare/v1.36.0...v1.37.0
[1.36.0]: https://github.com/Affy657/Movie-Picker/compare/v1.35.0...v1.36.0
[1.35.0]: https://github.com/Affy657/Movie-Picker/compare/v1.34.0...v1.35.0
[1.34.0]: https://github.com/Affy657/Movie-Picker/compare/v1.33.6...v1.34.0
[1.33.6]: https://github.com/Affy657/Movie-Picker/compare/v1.33.5...v1.33.6
[1.33.5]: https://github.com/Affy657/Movie-Picker/compare/v1.33.4...v1.33.5
[1.33.4]: https://github.com/Affy657/Movie-Picker/compare/v1.33.3...v1.33.4
[1.33.3]: https://github.com/Affy657/Movie-Picker/compare/v1.33.2...v1.33.3
[1.33.2]: https://github.com/Affy657/Movie-Picker/compare/v1.33.1...v1.33.2
[1.33.1]: https://github.com/Affy657/Movie-Picker/compare/v1.33.0...v1.33.1
[1.33.0]: https://github.com/Affy657/Movie-Picker/compare/v1.32.1...v1.33.0
[1.32.1]: https://github.com/Affy657/Movie-Picker/compare/v1.32.0...v1.32.1
[1.32.0]: https://github.com/Affy657/Movie-Picker/compare/v1.31.3...v1.32.0
[1.31.3]: https://github.com/Affy657/Movie-Picker/compare/v1.31.2...v1.31.3
[1.31.2]: https://github.com/Affy657/Movie-Picker/compare/v1.31.1...v1.31.2
[1.31.1]: https://github.com/Affy657/Movie-Picker/compare/v1.31.0...v1.31.1
[1.31.0]: https://github.com/Affy657/Movie-Picker/compare/v1.30.4...v1.31.0
[1.30.4]: https://github.com/Affy657/Movie-Picker/compare/v1.30.3...v1.30.4
[1.30.3]: https://github.com/Affy657/Movie-Picker/compare/v1.30.2...v1.30.3
[1.30.2]: https://github.com/Affy657/Movie-Picker/compare/v1.30.1...v1.30.2
[1.30.1]: https://github.com/Affy657/Movie-Picker/compare/v1.30.0...v1.30.1
[1.30.0]: https://github.com/Affy657/Movie-Picker/compare/v1.29.1...v1.30.0
[1.29.1]: https://github.com/Affy657/Movie-Picker/compare/v1.29.0...v1.29.1
[1.29.0]: https://github.com/Affy657/Movie-Picker/compare/v1.28.0...v1.29.0
[1.28.0]: https://github.com/Affy657/Movie-Picker/compare/v1.27.2...v1.28.0
[1.27.2]: https://github.com/Affy657/Movie-Picker/compare/v1.27.1...v1.27.2
[1.27.1]: https://github.com/Affy657/Movie-Picker/compare/v1.27.0...v1.27.1
[1.27.0]: https://github.com/Affy657/Movie-Picker/compare/v1.26.1...v1.27.0
[1.26.1]: https://github.com/Affy657/Movie-Picker/compare/v1.26.0...v1.26.1
[1.26.0]: https://github.com/Affy657/Movie-Picker/compare/v1.25.0...v1.26.0
[1.25.0]: https://github.com/Affy657/Movie-Picker/compare/v1.24.0...v1.25.0
[1.24.0]: https://github.com/Affy657/Movie-Picker/compare/v1.23.0...v1.24.0
[1.23.0]: https://github.com/Affy657/Movie-Picker/compare/v1.22.0...v1.23.0
[1.22.0]: https://github.com/Affy657/Movie-Picker/compare/v1.21.0...v1.22.0
[1.21.0]: https://github.com/Affy657/Movie-Picker/compare/v1.20.0...v1.21.0
[1.20.0]: https://github.com/Affy657/Movie-Picker/compare/v1.19.0...v1.20.0
[1.19.0]: https://github.com/Affy657/Movie-Picker/compare/v1.18.0...v1.19.0
[1.18.0]: https://github.com/Affy657/Movie-Picker/compare/v1.17.0...v1.18.0
[1.17.0]: https://github.com/Affy657/Movie-Picker/compare/v1.16.3...v1.17.0
[1.16.3]: https://github.com/Affy657/Movie-Picker/compare/v1.16.2...v1.16.3
[1.16.2]: https://github.com/Affy657/Movie-Picker/compare/v1.16.1...v1.16.2
[1.16.1]: https://github.com/Affy657/Movie-Picker/compare/v1.16.0...v1.16.1
[1.16.0]: https://github.com/Affy657/Movie-Picker/compare/v1.15.5...v1.16.0
[1.15.5]: https://github.com/Affy657/Movie-Picker/compare/v1.15.4...v1.15.5
[1.15.4]: https://github.com/Affy657/Movie-Picker/compare/v1.15.3...v1.15.4
[1.15.3]: https://github.com/Affy657/Movie-Picker/compare/v1.15.2...v1.15.3
[1.15.2]: https://github.com/Affy657/Movie-Picker/compare/v1.15.1...v1.15.2
[1.15.1]: https://github.com/Affy657/Movie-Picker/compare/v1.15.0...v1.15.1
[1.15.0]: https://github.com/Affy657/Movie-Picker/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/Affy657/Movie-Picker/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/Affy657/Movie-Picker/compare/v1.12.1...v1.13.0
[1.12.1]: https://github.com/Affy657/Movie-Picker/compare/v1.12.0...v1.12.1
[1.12.0]: https://github.com/Affy657/Movie-Picker/compare/v1.11.2...v1.12.0
[1.11.2]: https://github.com/Affy657/Movie-Picker/compare/v1.11.1...v1.11.2
[1.11.1]: https://github.com/Affy657/Movie-Picker/compare/v1.11.0...v1.11.1
[1.11.0]: https://github.com/Affy657/Movie-Picker/compare/v1.10.1...v1.11.0
[1.10.1]: https://github.com/Affy657/Movie-Picker/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/Affy657/Movie-Picker/compare/v1.9.1...v1.10.0
[1.9.1]: https://github.com/Affy657/Movie-Picker/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/Affy657/Movie-Picker/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/Affy657/Movie-Picker/compare/v1.7.2...v1.8.0
[1.7.2]: https://github.com/Affy657/Movie-Picker/compare/v1.7.1...v1.7.2
[1.7.1]: https://github.com/Affy657/Movie-Picker/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/Affy657/Movie-Picker/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/Affy657/Movie-Picker/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Affy657/Movie-Picker/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/Affy657/Movie-Picker/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/Affy657/Movie-Picker/compare/v1.3.2...v1.4.0
[1.3.2]: https://github.com/Affy657/Movie-Picker/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/Affy657/Movie-Picker/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Affy657/Movie-Picker/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Affy657/Movie-Picker/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Affy657/Movie-Picker/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/Affy657/Movie-Picker/compare/v0.1.0...v1.0.0
[0.1.0]: https://github.com/Affy657/Movie-Picker/releases/tag/v0.1.0
