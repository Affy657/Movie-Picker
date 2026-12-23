# Runbook : console d'administration

La console d'administration est un jeu de routes sous `/api/v1/admin` (`AdminController`) que seuls les comptes nommés administrateurs peuvent appeler. Elle lit les chiffres d'usage (`GET /admin/usage`), la liste des comptes (`POST /admin/accounts/search`, filtres et recherche dans un corps JSON pour qu'une adresse cherchée ne passe jamais dans une URL, donc dans aucun journal de requêtes ; l'API n'écrit aucun corps de requête dans ses journaux ni dans Sentry), le journal d'administration (`GET /admin/audit`) et l'état de la session (`GET /admin/session`), et elle modère : signalements de photos (`GET /admin/reports`, puis `POST /admin/reports/{id}/remove` ou `/dismiss`, procédure dans [`runbook-photo-moderation.md`](runbook-photo-moderation.md)) et suspension d'un compte (`POST /admin/accounts/{id}/suspend` et `/reactivate`, section « Suspendre un compte »). La liste des comptes ne rend jamais une adresse entière (`maskedEmail`, par `EmailMasking`), ni hachage, double authentification, passkey, identifiant d'un fournisseur, appareil ou adresse IP ; une recherche qui contient un `@` après le premier caractère cherche une adresse exacte, que la réponse ne répète pas. Sa date de dernière visite (`lastSeenAt`) est la plus récente de trois traces : la dernière requête d'une session encore conservée (`auth_sessions`, notée au plus une fois par heure), la dernière connexion d'un appareil connu (`known_devices`) et, pour un invité, son dernier renouvellement (`guestExpiresAt` moins les 90 jours de conservation) ; un compte déconnecté depuis longtemps sur un appareil oublié n'en a donc plus. Ce runbook dit comment nommer un administrateur, comment suspendre un compte, ce qui se passe quand l'accès est refusé, comment reprendre la main si la passkey est perdue et comment vérifier le journal. La décision et ses raisons sont dans l'[ADR 0015](adr/0015-console-d-administration.md).

## Qui entre, et comment

Une requête vers la console passe cinq contrôles, dans cet ordre :

1. **Une session du site.** Seul le cookie de session compte (`AuthPolicies.Admin`, schéma de cookie seul) : un jeton d'assistant (connexion Claude) ou une session invitée ne sont pas des sessions d'administrateur.
2. **Un compte nommé.** L'identifiant du compte doit figurer dans `ADMIN_USER_IDS`. Sinon, tout ce qui vit sous `/api/v1/admin` répond exactement comme une route qui n'existe pas : 404 `not_found`, même corps, quelle que soit la méthode (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`, `HEAD`) et même sur un chemin que la console ne sert pas, là où le framework aurait rendu 405. C'est `AdminConsoleConcealmentMiddleware` qui répond, avant tout limiteur de débit : à un visiteur qui inonde une route servie, l'API ne répond jamais 429, seulement 404, comme sur une route inconnue ; les plafonds ne s'appliquent qu'à l'administrateur. `AdminAuthorizationResultHandler` rend le même 404 en seconde ligne. L'API ne dit donc à un visiteur, un membre ou un assistant ni que la console existe, ni quelles routes elle sert. Le front, lui, le dit : la route `/admin` et le code de la page sont dans le bundle public, que n'importe qui peut lire. Ce qui protège la console, ce sont les contrôles qui suivent, pas son secret.
3. **Une requête du site lui-même.** Une requête dont l'en-tête `Sec-Fetch-Site` est présent et vaut autre chose que `same-origin` ou `none` est refusée en 403 `forbidden` (`AdminConsoleGateFilter`) ; `same-site` n'est admis qu'en Development, où le front et l'API tournent sur deux ports. Toute requête de la console qui n'est pas un `GET` doit porter `Content-Type: application/json`, sinon 400 `json_body_required` (`AdminJsonBodyFilter`, avant toute lecture du corps) : un formulaire d'un autre site ne peut envoyer que `text/plain`, `application/x-www-form-urlencoded` ou `multipart/form-data` sans demande préalable CORS, que l'API ne lui accorde pas. Safari n'envoie `Sec-Fetch-Site` qu'à partir de la version 16.4, alors que le plancher est 15.4 : sur un Safari plus ancien, c'est le cookie `SameSite=Lax` et cette exigence de JSON qui arrêtent une requête d'un autre site, pas l'en-tête.
4. **Une session ouverte par passkey.** La session porte la méthode qui l'a ouverte (`mp:auth_method`, posée par `CookieSignIn`) ; tout autre méthode (mot de passe, Google, GitHub, ou une session ouverte avant la version qui pose cette marque) reçoit 403 `admin_passkey_required`, avec la méthode dans `params.method` pour que la page dise « Cette session a été ouverte par mot de passe. », et le refus s'inscrit au journal (`console_access_denied`, avec la méthode en motif), au plus une fois par heure et par session (`ISharedQuota`, portée `admin-console-denial`) pour qu'un onglet resté ouvert ne remplisse pas le journal ; si l'entrée ne peut pas s'écrire, le créneau de l'heure est rendu et le refus suivant s'inscrit.
5. **Une connexion récente pour écrire.** Les actions d'écriture (marquées `[AdminWrite]` : retirer une photo, la laisser en ligne, suspendre, réactiver) demandent une connexion de moins de dix minutes (`RecentAuthentication`), sinon 403 `reauthentication_required` ; `GET /admin/session` dit jusqu'à quand la session peut écrire (`writableUntil`, `null` passé ce délai). La lecture n'est pas concernée.

La console est plafonnée à 60 lectures par minute et par compte (`admin-read`), la recherche de comptes comprise : c'est une lecture, même passée en `POST` (`[AdminReadThroughPost]`), elle ne demande pas de connexion récente et ne s'inscrit pas au journal. Lire les chiffres ou le journal ne s'inscrit pas au journal non plus. Les écritures sont plafonnées à 30 par minute et par compte (`admin-write`), et chacune s'inscrit au journal dans la même transaction que ce qu'elle change.

## Suspendre un compte

Une suspension arrête un compte qui enfreint les règles sans rien effacer : ses données, ses soirées, ses listes et ses notes restent. Tant qu'elle dure, le profil public du membre et tout ce qui s'y lit (films vus, proposés, à voir, statistiques, abonnements) répondent 404 et la recherche de membres ne le propose plus (`User.IsProfileShown`) ; seul un administrateur voit encore le profil (`ShownProfiles`). Ses listes publiques restent lisibles. La réactivation rend tout visible. La suspension se décide depuis la liste des comptes de la console, qui montre `suspendedAt` (date de la suspension, `null` pour un compte actif).

`POST /api/v1/admin/accounts/{id}/suspend` prend une règle et une note facultative (300 caractères au plus). Les règles sont celles des photos, `violent_sexual_hateful` (1), `person_without_consent` (2), `impersonation` (3) et `illegal` (4), plus `spam_or_bot` (5) pour un compte de spam ou piloté par un robot. Dans une seule transaction, l'API :

1. pose la suspension sur le compte (`suspension`, date et règle, écriture à version optimiste) ;
2. retire les connexions d'assistant (Claude) et leurs jetons, et les autorisations en cours ;
3. ferme toutes les sessions du compte ;
4. inscrit l'action au journal (`admin_account_suspended`, le compte en cible, `rule=<règle> note=<note>` en motif).

Une fois la transaction validée, elle ferme de nouveau les sessions et retire de nouveau les connexions d'assistant : une connexion qui a lu le compte avant la suspension et posé sa session pendant la transaction n'était pas encore visible d'elle.

Puis elle écrit au membre « Votre compte Movie Picker est suspendu », avec la date, la règle, le fait qu'une personne a décidé, ce qui reste en place et l’adresse de contact pour contester. Un courriel qui ne part pas n'annule pas la suspension (erreur `Moderation: the moderation-account-suspended notice ...` dans les journaux et Sentry).

Sont refusés : son propre compte (403 `cannot_suspend_self`), un compte nommé dans `ADMIN_USER_IDS` (403 `cannot_suspend_admin`, le retirer d'abord de la variable), un compte invité (403 `cannot_suspend_guest`, il expire seul), un compte déjà suspendu (409 `account_already_suspended`).

Tant que la suspension dure, toute connexion est refusée en 403 `account_suspended` : mot de passe, fin de la double authentification, passkey, Google et GitHub (le retour de connexion renvoie vers la page de connexion avec `oauthError=account_suspended`). `CookieSignIn` relit le compte avant de poser une session, en dernier filet, et une seconde fois après l'avoir posée : suspendu entre les deux lectures, le compte perd aussitôt toutes ses sessions. Avec une double authentification, le refus n'est donné qu'après le second facteur, pour que le mot de passe seul n'apprenne pas qu'un compte est suspendu. L'échange d'un jeton d'assistant relit de même le compte après avoir émis les jetons et retire la connexion s'il a été suspendu entretemps. Un assistant ne peut plus échanger un code ni renouveler un jeton (`invalid_grant`). Une règle qu'une révision ne connaît pas (ajoutée par une version plus récente) laisse le compte suspendu, sans règle nommée. Une session restée en cache sur une autre instance peut encore servir jusqu'à 30 secondes (C14 de `docs/technical-debt.md`).

`POST /api/v1/admin/accounts/{id}/reactivate` (note facultative) lève la suspension (`admin_account_reactivated`) et écrit au membre « Votre compte Movie Picker est réactivé » ; un compte qui n'est pas suspendu répond 409 `account_not_suspended`. Le membre se reconnecte comme avant ; ses connexions d'assistant sont à refaire.

## Prévenir les administrateurs

Chaque compte de `ADMIN_USER_IDS` reçoit une notification, dans sa boîte et par push, quand le signalement d'une photo s'ouvre ou se rouvre ([`runbook-photo-moderation.md`](runbook-photo-moderation.md)), quand une notification de soirée est abandonnée (section « Notifications en échec ») et à chaque compte créé, par mot de passe, passkey, Google ou GitHub ; un invité n'en déclenche pas. Une panne peut faire abandonner beaucoup de notifications d'un coup : tant qu'un administrateur n'a pas lu l'alerte précédente de cette sorte, il n'en reçoit pas d'autre. Toutes mènent à `/admin` et se coupent séparément dans Paramètres / Notifications, groupe « Administration », que seul un administrateur voit. Elles remplacent le courriel de modération à l'adresse de contact et l'alerte Cloud Monitoring « Nouveau compte utilisateur ». Au plus 50 de chaque sorte par jour (`AdminAlerts`) ; un échec d'écriture ou de push laisse une erreur `AdminAlert:` dans les journaux sans gêner l'inscription ni le signalement.

## Notifications en échec

Une notification de soirée (film proposé, tirage, date changée, soirée annulée, participant retiré, soirée ou sondage de groupe, rôle d'hôte transmis) part par l'outbox `notification_outbox` (`EventAudienceNotifier`). `NotificationOutboxPass` la reprend avec un délai qui double à chaque échec et l'abandonne après six tentatives ou 24 heures. Une entrée abandonnée n'est plus effacée : elle reste en échec, avec la date de l'abandon (`failedAt`), le nombre d'essais et la cause du dernier (`lastError`, liste fermée : `timeout` « délai dépassé », `conflict` « écriture concurrente », `unreachable` « base de données ou service injoignable », `unexpected` « erreur inattendue » ; aucun texte d'exception, donc aucune donnée personnelle). L'abandon reste signalé une fois par une erreur dans les journaux et Sentry (`... notification for movie night ... abandoned after ... attempts`). La passe ne reprend jamais une entrée en échec, et l'index TTL `notification_outbox_failedAt_ttl` l'efface 30 jours après l'abandon (`NotificationOutboxPass.FailedRetention`). La suppression d'une soirée efface aussi ses entrées en échec.

La section « À traiter » de la console les montre après les photos signalées, la plus récente d'abord (`GET /api/v1/admin/notifications/failed`, 50 au plus) : le type de notification et le titre de la soirée (ou le nom du groupe pour un sondage), puis le nombre d'essais, la date et la cause. La réponse donne aussi `recipientsLeft`, le nombre de destinataires que la notification n'a pas encore atteints quand elle vise des comptes nommés (`null` quand elle vise les participants, lus au moment de l'envoi). Le titre est celui de la soirée si elle existe encore, sinon celui qu'elle portait quand la notification a été écrite (`eventSlug` vaut alors `null`).

- **Relancer** (`POST /api/v1/admin/notifications/{id}/resend`, corps JSON, note facultative) remet l'entrée en attente comme si elle venait d'être écrite : essais à zéro, date de la notification à l'heure de la relance, et inscrit `admin_notification_resent` au journal (`notification=<id> type=<type> event=<soirée>` en motif) dans la même transaction. L'API tente ensuite l'envoi tout de suite ; s'il échoue, la passe le reprend comme toute entrée. Les destinataires déjà atteints (`DeliveredUserIds`) ne reçoivent rien de plus : au plus une notification par boîte et un push. Une notification qui désigne une soirée qui n'existe plus répond 409 `notification_event_gone` : l'entrée est effacée et le journal inscrit `admin_notification_dismissed` (motif suivi de `cause=event_gone`, « Soirée supprimée » dans la console) dans la même transaction. Une notification qui désigne une soirée déjà commencée répond 409 `notification_event_past` et reste telle quelle, sans entrée au journal : relancée, elle atteindrait jusqu'à 30 jours plus tard des participants arrivés depuis, avec des nouvelles périmées ; il ne reste qu'à l'écarter. L'annonce d'une soirée annulée et un sondage de groupe ne désignent aucune soirée et se relancent toujours. La console écrit le refus au-dessus de la liste, où il reste quand la liste relue a perdu la ligne, jusqu'à la relance suivante ou la croix.
- **Écarter** (`POST /api/v1/admin/notifications/{id}/dismiss`) efface l'entrée et inscrit `admin_notification_dismissed`.

Une entrée inconnue répond 404 `failed_notification_not_found`, une entrée qui n'est pas en échec (relancée entretemps) 409 `notification_not_failed`. La console relit la liste après chaque réponse, refus compris. Comme toute action de la console, il faut une passkey utilisée il y a moins de dix minutes.

Une entrée qui attend encore garde aussi la cause de son premier échec, quand l'envoi tenté dès l'écriture échoue (`lastError` posé par `EventAudienceNotifier`) : une entrée abandonnée sans aucun essai de la passe (passe arrêtée plus de 24 heures) montre donc quand même pourquoi. Les erreurs du pilote MongoDB y sont rangées par leur nom de type, faute de pouvoir les nommer depuis la couche applicative : un `…TimeoutException` (délai d'une requête dépassé) est `timeout`, un `…ConnectionException` (connexion perdue ou refusée) `unreachable`.

Retour arrière : une révision de l'API antérieure à celle qui garde les entrées en échec (la version qui suit la 1.89.0) ne les connaît pas. Elle ne les reprend pas pour autant : l'abandon repousse leur `availableAt` à la fin du calendrier (`QueuedNotification.NeverDue`), donc sa passe, qui ne lit que cette date, ne les trouve jamais dues et n'envoie rien deux fois. Elles restent invisibles tant que cette révision sert, et l'index TTL `notification_outbox_failedAt_ttl`, qu'elle ne retire pas, les efface toujours 30 jours après l'abandon ; revenu à la version courante, la console les montre de nouveau.

## Recours

Chaque courriel de décision (photo retirée, compte suspendu) donne l'adresse de contact (`CONTACT_EMAIL_ADDRESS`) et invite à écrire dans les six mois avec son pseudo. Un recours se traite à la main : relire l'entrée du journal (règle, note, date), regarder de nouveau l'image ou le compte, et répondre depuis l'adresse de contact. Une décision renversée se défait par la console (réactiver un compte) ; une photo retirée ne revient pas, le membre la téléverse de nouveau.

## Passkeys d'un administrateur

La passkey est la seule clé de la console : en ajouter une, c'est ouvrir la console à un nouvel appareil. Sur un compte nommé dans `ADMIN_USER_IDS` qui a déjà au moins une passkey, ajouter ou retirer une passkey demande donc une session ouverte par passkey, et récente (dix minutes, comme toute opération sensible) ; depuis une session ouverte par mot de passe, Google ou GitHub, l'API répond 403 `admin_passkey_change_requires_passkey`, sans repli sur la confirmation par mot de passe (`AdminPasskeyChanges`). La règle est vérifiée au début de l'enregistrement et de nouveau à sa fin, sur le compte relu : une cérémonie commencée depuis une session ouverte par mot de passe quand le compte n'avait aucune passkey ne se termine pas si une passkey a été enregistrée entre-temps. Un administrateur qui n'a encore aucune passkey enregistre la première comme tout le monde : c'est elle qui lui ouvre la console. Tant que c'est le cas, qui tient sa boîte aux lettres peut réinitialiser le mot de passe puis enregistrer cette première passkey à sa place : la réinitialisation s'inscrit au journal et part en alerte (section suivante), mais rien ne l'empêche. Ne nommer un compte qu'une fois sa passkey enregistrée.

Chaque ajout ou retrait sur un compte administrateur s'inscrit au journal (`admin_passkey_added`, `admin_passkey_removed`, l'identifiant de la passkey en motif), dans la même transaction que l'écriture, et part en alerte par e-mail à l'adresse du compte, avec le lien vers ses réglages de sécurité. L'alerte part une fois la transaction validée, hors de la requête : une connexion coupée par le navigateur ne l'annule pas. Un e-mail qui ne part pas, pour quelque raison que ce soit (refus du fournisseur, délai dépassé, erreur inattendue), n'annule pas le changement : l'échec est journalisé en avertissement (`AdminPasskey: alert not delivered`, avec l'action) et l'entrée du journal reste la trace de référence.

## Réinitialisation du mot de passe d'un administrateur

Sur un compte nommé dans `ADMIN_USER_IDS`, la réinitialisation par le lien envoyé par e-mail garde les passkeys et leur identifiant d'utilisateur WebAuthn. Elle fait tout le reste comme pour un autre compte : nouveau mot de passe, liaisons Google et GitHub retirées, toutes les sessions fermées, appareils et abonnements aux notifications oubliés. Elle s'inscrit au journal (`admin_password_reset`, le compte comme auteur et comme cible), dans la même transaction que le nouveau mot de passe et la consommation du lien, et part en alerte par e-mail à l'adresse du compte (étiquette `admin-password-reset`), comme un changement de passkey. Une réinitialisation que l'administrateur n'a pas demandée veut dire que quelqu'un lit sa boîte aux lettres : sécuriser la messagerie d'abord, puis se reconnecter par passkey et vérifier la liste des passkeys.

La connexion Google ou GitHub qui reprend un compte dont l'adresse n'a jamais été confirmée garde de même les passkeys d'un compte administrateur.

## Nommer un administrateur

La liste ne s'écrit jamais dans le dépôt. Elle vit dans une variable GitHub de chaque environnement de déploiement, que `deploy.yml` transmet à la révision Cloud Run.

1. Relever l'identifiant du compte : connecté sur le site, ouvrir `https://www.movie-picker.fr/api/v1/auth/me` (`https://staging.movie-picker.fr/api/v1/auth/me` en recette) et copier `userId`, 24 caractères hexadécimaux en minuscules. Les comptes de recette et de production sont distincts : l'identifiant n'est pas le même d'une étape à l'autre.
2. Dans GitHub, `Settings / Environments / production / Environment variables`, créer ou modifier `ADMIN_USER_IDS`. Plusieurs comptes se séparent par des virgules, sans espace. Même geste dans l'environnement `staging` pour la recette.
3. Redéployer l'étape : la valeur n'est lue qu'au démarrage d'une révision. `gh workflow run deploy.yml --ref master -f stage=staging -f target=all`, puis la même commande avec `-f stage=production` une fois la recette vérifiée (règles de `AGENTS.md`, section Déployer).

`deploy.yml` refuse de déployer une valeur qui n'est pas une liste d'identifiants (`::error::ADMIN_USER_IDS must list account ids`). Une variable absente ou vide veut dire : personne.

Pour retirer un administrateur, enlever son identifiant de la variable et redéployer. Tant que la nouvelle révision ne sert pas, l'ancienne liste vaut encore.

Le profil (`GET /api/v1/auth/me` et les routes qui le renvoient) porte `isAdmin`, vrai pour un compte nommé quelle que soit la méthode de connexion : c'est ce qui permet à l'interface de proposer la console, puis d'expliquer qu'il faut une passkey.

## Accès refusé faute de passkey

Un administrateur connecté par mot de passe, Google ou GitHub reçoit 403 `admin_passkey_required` et l'interface lui dit de se reconnecter avec sa passkey. Chaque refus s'inscrit au journal (`console_access_denied`, motif `email`, `google`, `github` ou `unknown`) : une série de refus inattendus pour un compte administrateur est un signal à regarder.

Pour entrer :

1. ajouter une passkey depuis les réglages de sécurité du compte, si ce n'est pas déjà fait ;
2. se déconnecter ;
3. se reconnecter avec la passkey.

## Bris de glace : passkey perdue

La console ne connaît pas d'autre porte que la passkey, c'est voulu. Tant qu'il reste une passkey sur un appareil accessible, s'en servir pour se connecter, puis retirer la passkey perdue et en enregistrer une nouvelle depuis les réglages de sécurité.

Si toutes les passkeys du compte administrateur sont perdues, le site ne laisse plus en ajouter une, et la réinitialisation du mot de passe ne les retire pas (sections précédentes) : ce n'est pas une voie de bris de glace. Deux voies, à choisir selon l'urgence :

1. **Retirer le compte de la liste.** Enlever son identifiant de `ADMIN_USER_IDS` et redéployer (section « Nommer un administrateur »). Le compte redevient un compte ordinaire : se connecter par mot de passe, Google ou GitHub (la double authentification reste demandée ; si le mot de passe est perdu aussi, la réinitialisation par e-mail fonctionne alors comme pour tout compte, et retire les passkeys au passage), retirer les passkeys perdues, en enregistrer une nouvelle, puis remettre l'identifiant dans la variable et redéployer. Au besoin, nommer d'abord un autre compte qui a sa passkey, pour garder la main pendant ce temps.
2. **Retirer les passkeys dans la base.** Sans redéploiement, supprimer les passkeys du compte directement dans MongoDB, ce qui le ramène au cas d'un administrateur sans passkey, qui enregistre la première depuis une session ordinaire :

   ```js
   db.users.updateOne({ _id: ObjectId("<identifiant>") }, { $set: { passkeys: [] }, $inc: { version: 1 } })
   ```

   Se connecter ensuite par une autre méthode, enregistrer une nouvelle passkey, se déconnecter et se reconnecter avec elle. Ce geste ne passe pas par l'API : il ne s'inscrit pas au journal, et c'est l'enregistrement de la nouvelle passkey qui y apparaît (`admin_passkey_added`). Le noter dans le suivi de l'incident.

Le journal garde la trace des refus, des changements de passkey et des réinitialisations de mot de passe de chaque compte administrateur.

## Vérifier le journal

Le journal (`admin_audit` dans MongoDB) est une chaîne : chaque entrée porte son numéro (`seq`), sa date, l'auteur, l'action (son nom tel qu'il a été écrit, `console_access_denied`, `admin_passkey_added`, `admin_passkey_removed`, `admin_password_reset`, `admin_photo_removed`, `admin_photo_dismissed`, `admin_account_suspended`, `admin_account_reactivated`, `admin_notification_resent`, `admin_notification_dismissed` : une révision plus ancienne vérifie encore une action qu'elle ne connaît pas, que la page affiche « Action inconnue »), la cible et le motif éventuels (la chaîne ne garde que l'identifiant de la cible : son pseudo est relu à l'affichage, et la console écrit « compte supprimé » quand elle n'existe plus), l'identifiant de trace de la requête, l'empreinte de l'entrée précédente et sa propre empreinte SHA-256 (`AdminAuditChain.HashOf`). Le document `admin_audit_head` garde le dernier numéro et la dernière empreinte ; une entrée s'écrit dans la même transaction que l'action qu'elle décrit.

`GET /api/v1/admin/audit` rend une page d'entrées, des plus récentes aux plus anciennes (`limit`, 20 par défaut et 100 au plus, puis `before=<nextBefore>` pour la page suivante), et l'état de la chaîne entière : `chain` vaut `intact` ou `broken`, et `brokenAtSeq` donne la première entrée en défaut. La vérification relit toute la chaîne en flux, hors transaction et sans charger les entrées en mémoire, jusqu'à la tête lue avant la page (une entrée ajoutée pendant la lecture attend la lecture suivante). Elle part de la plus ancienne entrée conservée et contrôle chaque empreinte, chaque lien vers l'entrée précédente, l'absence de trou dans la numérotation et l'accord du dernier maillon avec la tête. Une entrée modifiée, supprimée ou insérée dans la base casse la chaîne.

Ce contrôle ne voit pas une réécriture complète, faite par quelqu'un qui aurait recalculé toutes les empreintes et la tête. Pour cela, l'API écrit après chaque entrée une ligne `AdminAudit seq=<n> action=<action> hash=<empreinte>` dans ses journaux, que Cloud Logging garde hors de la base : un sink les recopie dans le bucket de journaux `audit`, gardé 400 jours (`google_logging_project_sink.admin_audit_anchors`, `infra/README.md`). Pour comparer :

```bash
gcloud logging read --bucket=audit --location=europe-west1 --view=_AllLogs \
  'jsonPayload.State.AdminAuditHash:* AND resource.labels.service_name="movie-picker-api"' \
  --format='value(timestamp, jsonPayload.State.AdminAuditSeq, jsonPayload.State.AdminAuditHash)'
```

En recette, le service s'appelle `movie-picker-api-staging`. Dans la console Google Cloud, l'explorateur de journaux trouve les mêmes lignes en cherchant `AdminAudit` (sur le bucket `audit` pour remonter au-delà de 30 jours). Chaque numéro présent dans les journaux doit exister dans `/admin/audit` avec la même empreinte, et la dernière ligne doit correspondre à la tête. Un numéro que la base n'a plus alors qu'il a moins de 400 jours, ou une empreinte qui diffère, signale une altération de la base : la traiter comme un incident de sécurité.

## Rétention

- Une entrée du journal vit 400 jours (index TTL `admin_audit_at_ttl`, `AdminAuditChain.Retention`), comme les ancres du bucket `audit`. La plus ancienne entrée conservée pointe vers une entrée expirée : la vérification la prend pour point de départ et ne la compte pas comme une rupture, sauf si l'entrée qu'elle désigne avait moins de 400 jours.
- La suppression d'un compte n'efface pas les entrées qui le citent, comme auteur ou comme cible : ce sont des traces de sécurité, pas des données de l'utilisateur (`PersistedReferenceInventoryTests`). Elles partent avec leur TTL.
- Le bucket `_Default` de Cloud Logging ne garde ces lignes que 30 jours ; seule la copie du bucket `audit` vaut pour la vérification au-delà.
