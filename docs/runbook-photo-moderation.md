# Runbook : retirer une photo signalée

Un membre connecté peut signaler la photo de profil ou la bannière d'un autre membre depuis son profil public (bouton « Plus d’actions » à côté de « Partager »). L'API (`POST /api/v1/users/{handle}/photo-reports`) garde alors le signalement et prévient chaque administrateur par une notification. Ce runbook dit quoi en faire. Le geste de tous les jours est la console d'administration (`/admin`, [`runbook-admin.md`](runbook-admin.md)), qui retire la photo ou la laisse en ligne et prévient les personnes concernées ; la commande `pnpm run photo:remove` reste en secours, quand la console n'est pas joignable.

## Le signalement gardé

Chaque image signalée a un document dans la collection `photo_reports`, un seul par image (index unique `photo_reports_photoKey_unique`) quel que soit le nombre de signalements : le compte propriétaire, le type (`avatar` ou `banner`), la clé de l'image, les comptes qui l'ont signalée avec la date de leur premier signalement, les dates du premier et du dernier signalement, leur nombre, l'état (`open`, `removed`, `dismissed` ou `obsolete`), la date et la règle de la décision, et les comptes déjà prévenus de l'issue. Un nouveau signalement d'une image laissée en ligne la rouvre s'il vient d'un compte qui ne l'avait pas encore signalée ; le même compte qui signale de nouveau ne la rouvre pas.

Un signalement vit 400 jours après le dernier signalement (index TTL `photo_reports_lastReportedAt_ttl`, `PhotoReport.Retention`). La suppression d'un compte efface les signalements de ses images et le retire de la liste des comptes qui ont signalé (`DeleteAccountHandler`) ; il n'apparaît pas dans l'export RGPD.

## La notification

- Destinataires : chaque compte de `ADMIN_USER_IDS` ([`runbook-admin.md`](runbook-admin.md)), dans sa boîte de réception et par push s'il a activé les notifications push. Chacun peut la couper dans Paramètres / Notifications, groupe « Administration » (« Une photo est signalée »).
- Texte : « La photo de profil de @<handle> a été signalée » ou « La bannière de @<handle> a été signalée ». Rien sur le compte qui signale. La notification ouvre la console (`/admin`).
- Volume : une notification quand un signalement s'ouvre, au premier signalement de l'image ou quand un nouveau compte signale une image laissée en ligne ; les signalements suivants ne font que monter son compte dans la console. Un administrateur qui signale lui-même une image n'est pas prévenu de son propre signalement. Au plus 50 par jour pour toutes les images (`AdminAlerts`, compteur partagé de `ISharedQuota`) ; chaque compte peut signaler 5 fois par heure (`ProfilePhotoReportPolicy`). Au-delà, rien ne part mais le signalement est gardé et la console le montre. Une image dont le signalement est déjà décidé et que le même compte signale de nouveau ne prévient personne.
- Une notification qui ne peut pas s'écrire laisse une erreur `AdminAlert: the photoreported alert about ...` dans les journaux et dans Sentry : le signalement n'est pas perdu, la console le montre.

## La console

La page des signalements de la console (`GET /api/v1/admin/reports`) liste les signalements ouverts dont l'image est encore affichée : la photo de profil active du compte, ou la bannière photo quand c'est elle que le profil montre. Une image que le membre a remplacée ou supprimée depuis ne s'y montre plus : la liste ferme son signalement en `obsolete`, sans courriel ni entrée au journal, pour qu'il ne reste pas ouvert jusqu'à son expiration et ne cache pas les autres derrière lui (la liste parcourt au plus mille signalements ouverts, et ceux qu'elle ferme ainsi n'entrent pas dans ce compte). Une image seulement masquée (photo de profil désactivée, bannière qui montre un film) garde son signalement ouvert, puisque le membre peut la remettre. La liste va du dernier signalement au plus ancien et s'arrête à 50 ; chaque ligne donne le type d'image, le compte (identifiant, handle, nom affiché), l'image, le nombre de signalements et leurs premières et dernières dates.

Deux décisions, chacune une écriture de la console (session ouverte par passkey depuis moins de dix minutes, [`runbook-admin.md`](runbook-admin.md)) :

- **Retirer** (`POST /api/v1/admin/reports/{id}/remove`, une règle et une note facultative) : la règle est l'une des quatre règles des photos, `violent_sexual_hateful` (1), `person_without_consent` (2), `impersonation` (3) ou `illegal` (4). Le retrait fait ce que fait le membre quand il supprime sa photo : le pointeur du compte part (`avatarPhoto`, ou `bannerPhoto` et la bannière qui la montrait), sa `version` monte, l'image est supprimée de `avatar_photos` ou `banner_photos`, et le profil retombe sur l'avatar généré ou sur l'absence de bannière. Le signalement passe à `removed` et l'action s'inscrit au journal (`admin_photo_removed`), dans la même transaction. Si le membre a changé de photo depuis le signalement, rien n'est écrit, le signalement passe à `obsolete` et l'API répond 409 `reported_photo_changed` : c'est sa nouvelle photo qu'il faudrait juger, sur un nouveau signalement.
- **Laisser en ligne** (`POST /api/v1/admin/reports/{id}/dismiss`, une note facultative) : la photo reste, le signalement passe à `dismissed` et l'action s'inscrit au journal (`admin_photo_dismissed`).

Un signalement déjà décidé répond 409 `photo_report_decided`. La décision relit le signalement dans sa transaction et ne s'écrit que s'il n'a pas bougé depuis cette lecture (même nombre et même date du dernier signalement) : un compte qui signale pendant la décision est donc compté parmi ceux qu'elle prévient, et deux décisions simultanées n'en laissent passer qu'une, l'autre répondant 409 `photo_report_decided`. Le motif de l'entrée du journal donne le type, la clé de l'image, la règle et la note (`kind=avatar key=<clé> rule=impersonation note=<note>`).

Une fois la décision écrite, l'API prévient par courriel, en français et depuis l'adresse d'envoi habituelle :

- après un retrait, le propriétaire (« Votre photo de profil a été retirée de Movie Picker » ou « Votre bannière a été retirée de Movie Picker »), avec la date, la règle, le fait qu'une personne a décidé, un lien pour choisir une autre image et l'adresse de contact pour contester dans les six mois ;
- après un retrait comme après un maintien, chaque compte qui a signalé l'image et n'a pas encore été prévenu (« Votre signalement sur Movie Picker a été traité »). Le propriétaire n'est jamais prévenu d'un maintien, ni du nom de qui l'a signalé.

Un courriel qui ne part pas n'annule pas la décision : il laisse une erreur `Moderation: the ... notice to ... could not be sent` dans les journaux et dans Sentry, et il faut alors écrire à la main depuis l'adresse de contact.


## Décider

Ouvrir l'adresse directe de l'image : c'est elle qui a été signalée, même si le membre l'a changée depuis (une image remplacée reste servie dix minutes, `StoredPhoto.ReplacedPhotoLifetime`, puis l'index TTL de MongoDB l'efface). Rien n'oblige à retirer : un signalement infondé se laisse sans suite.

## Retirer sans la console

La commande suivante est le geste de secours, quand la console ne répond pas. Elle ne touche pas au signalement gardé, qui reste ouvert jusqu'à ce que la console le décide ou que son TTL l'efface, et ne prévient personne.

Prérequis : Docker lancé ; `gcloud` connecté au projet qui porte le secret `MONGODB_URI`, ou `MONGODB_URI` posé dans l'environnement (comme pour `pnpm run usage`).

```bash
pnpm run photo:remove -- --handle <handle> --photo avatar
pnpm run photo:remove -- --handle <handle> --photo banner
```

Le handle s'écrit avec ou sans `@`, en majuscules ou non. `--db moviepicker_dev` vise la base de développement ; sans `--db`, la commande écrit **en production**.

En une transaction, la commande :

1. retire du compte le pointeur vers l'image (`avatarPhoto`, ou `bannerPhoto` et la bannière quand elle montrait cette image ; une bannière de film reste) ;
2. incrémente sa `version`, pour qu'une écriture de l'API qui tenait l'ancien compte échoue en `concurrent_update` au lieu de remettre la photo ;
3. supprime toutes les images de ce type que le compte possède dans `avatar_photos` ou `banner_photos`, y compris une image remplacée qui attendait son TTL.

Le premier geste est celui qui compte : supprimer l'image sans retirer le pointeur laisserait le profil pointer vers une image en 404, et l'avatar retomberait sans bruit sur les initiales. Après le retrait, le profil affiche l'avatar généré du membre (ou ses initiales) et plus de bannière photo.

La commande affiche ce qu'elle a fait : `Removed the profile photo <clé> of @<handle> (N stored image(s) deleted).`, ou `@<handle> has no profile photo: nothing was changed.` quand il n'y a rien à retirer (photo déjà supprimée par son auteur, par exemple). Un handle inconnu arrête la commande avec une erreur, sans rien écrire.

## Ce que la commande ne fait pas

- **Vider les caches.** L'image est servie `public, max-age=86400, immutable` : un navigateur qui l'a déjà affichée peut la garder jusqu'à un jour. Plus aucune page ne la demande après le retrait, et l'API répond 404 à son adresse.
- **Prévenir le membre et ceux qui ont signalé.** La console le fait ; après la commande, il faut leur écrire depuis l'adresse de contact.
- **Décider le signalement.** Il reste ouvert dans `photo_reports` ; la console ne le montre plus puisque l'image n'est plus affichée.
- **Empêcher un nouvel envoi.** Le membre peut téléverser une autre image ; il n'existe pas de blocage par image. Une récidive se traite par la suspension du compte depuis la console ([`runbook-admin.md`](runbook-admin.md), « Suspendre un compte »).

## Vérifier

La commande est testée contre une vraie MongoDB par `scripts/mongo-tests/remove-photo.test.mjs` (joué par `pnpm run test:api:mongo`), sur des documents semés dont les champs sont ceux que les classes `*Document` de l'API déclarent ; ses arguments par `scripts/remove-photo.test.mjs`. Après un retrait en production, ouvrir le profil : la photo ne doit plus y être, et son adresse directe doit répondre 404.
