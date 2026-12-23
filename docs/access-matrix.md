# Matrice des droits

Ce tableau dit, pour chaque route de l'API, ce que chaque rôle a le droit de faire. `AccessMatrixTests` le lit et rejoue chaque ligne contre la vraie API, avec une vraie base MongoDB et de vraies sessions. Une case fausse fait échouer la CI, une route sans ligne aussi, une ligne sans route aussi.

## Lire une case

| Case | Sens |
|---|---|
| `oui` | la règle d'accès laisse passer la demande, même si elle peut ensuite être refusée pour son contenu |
| `401` | il faut une session |
| `403` | la session est connue, mais ce rôle n'a pas ce droit |
| `404` | la réponse ne dit pas si la ressource existe |
| `400`, `409` | le rôle a accès à la route, mais ce geste n'a pas de sens pour lui (se suivre soi-même, quitter le groupe qu'on a créé) |
| `sans effet` | la réponse est un succès, mais rien n'a changé en base |

Pour toute case autre que `oui` sur une écriture, le test compare l'état de la base avant et après : un refus qui aurait quand même écrit fait échouer la ligne. Restent hors de cette comparaison le journal d'administration, qui note justement les refus, et la dernière visite d'une session (sa date et son navigateur).

La colonne `Cas` distingue les situations où la même route répond autrement : agir pour soi ou au nom d'un autre, sur son film ou sur celui d'un autre.

## Ajouter une route

1. Ajouter sa ligne dans la famille qui lui ressemble, avec la règle voulue et non la réponse constatée.
2. Si la route demande un corps, un paramètre ou une mise en place, l'écrire dans la fiche de la famille (`AccessMatrix/*Probes.cs`). Sans cela, elle est appelée avec un corps vide.
3. Lancer `dotnet test --filter AccessMatrixTests`, avec `MONGODB_TEST_URI`.

Une case se corrige quand la règle change, jamais pour faire passer le test.

Un titre de niveau 2 suivi d'un tableau dont la première colonne est `Route` est une famille. Les rôles sont ceux de ses colonnes.

## Pages et catalogue

Ce que tout le monde peut lire, avec ou sans compte, et deux dépôts anonymes : les rapports du navigateur sur la politique de sécurité et les compteurs d'usage.

| Route | Cas | Visiteur | Invité | Membre | Admin |
|---|---|---|---|---|---|
| `GET /api/v1/avatars/{key}` | | oui | oui | oui | oui |
| `GET /api/v1/banners/{key}` | | oui | oui | oui | oui |
| `POST /api/v1/csp-reports` | | oui | oui | oui | oui |
| `GET /e/{slug}` | | oui | oui | oui | oui |
| `GET /r/{slug}` | | oui | oui | oui | oui |
| `GET /health` | | oui | oui | oui | oui |
| `GET /health/ready` | | oui | oui | oui | oui |
| `GET /film/{slug}` | | oui | oui | oui | oui |
| `GET /serie/{slug}` | | oui | oui | oui | oui |
| `GET /api/v1/movies/search` | | oui | oui | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/details` | | oui | oui | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/backdrops` | | oui | oui | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/trigger-warnings` | | oui | oui | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/streaming-links` | | oui | oui | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/letterboxd-rating` | | oui | oui | oui | oui |
| `GET /api/v1/movies/showcase` | | oui | oui | oui | oui |
| `GET /api/v1/movies/letterboxd-top` | | oui | oui | oui | oui |
| `GET /api/v1/movies/letterboxd-top/ranks` | | oui | oui | oui | oui |
| `GET /api/v1/movies/showcase/themes` | | oui | oui | oui | oui |
| `GET /api/v1/movies/collections` | | oui | oui | oui | oui |
| `GET /api/v1/notifications/vapid-public-key` | | oui | oui | oui | oui |
| `GET /api/v1/people/search` | | oui | oui | oui | oui |
| `GET /api/v1/people/{personId}/credits` | | oui | oui | oui | oui |
| `GET /api/v1/posters/{posterKey}` | | oui | oui | oui | oui |
| `GET /api/v1/posters/tmdb/{size}/{file}` | | oui | oui | oui | oui |
| `GET /u/{slug}` | | oui | oui | oui | oui |
| `GET /u/{slug}/{section}` | | oui | oui | oui | oui |
| `GET /api/v1/recaps/{recapSlug}` | | oui | oui | oui | oui |
| `GET /robots.txt` | | oui | oui | oui | oui |
| `GET /api/v1/search` | | oui | oui | oui | oui |
| `GET /api/v1/status/history` | | oui | oui | oui | oui |
| `GET /api/v1/status/objectives` | | oui | oui | oui | oui |
| `GET /sitemap.xml` | | oui | oui | oui | oui |
| `POST /api/v1/usage-counts` | | oui | oui | oui | oui |
| `GET /b/{slug}` | | oui | oui | oui | oui |
| `GET /api/v1/year-reviews/{slug}` | | oui | oui | oui | oui |
| `GET /` | | oui | oui | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/nights` | | 401 | 403 | oui | oui |
| `GET /api/v1/movies/tmdb/{tmdbId}/friends-watched` | | 401 | 403 | oui | oui |

## Connexion

Les portes d'entrée : elles s'adressent à quelqu'un qui n'a pas encore de session. `oui` veut dire que la route examine la demande, pas qu'elle ouvre une session sans preuve.

| Route | Cas | Visiteur | Invité | Membre | Admin |
|---|---|---|---|---|---|
| `POST /api/v1/auth/guest/resume` | | oui | oui | 409 | 409 |
| `POST /api/v1/auth/register` | | oui | oui | oui | oui |
| `POST /api/v1/auth/login` | | oui | oui | oui | oui |
| `POST /api/v1/auth/two-factor/verify` | | oui | oui | oui | oui |
| `GET /api/v1/auth/oauth/providers` | | oui | oui | oui | oui |
| `GET /api/v1/auth/oauth/{provider}/start` | | oui | oui | oui | oui |
| `GET /api/v1/auth/oauth/{provider}/callback` | | oui | oui | oui | oui |
| `POST /api/v1/auth/email-verification/confirm` | | oui | oui | oui | oui |
| `POST /api/v1/auth/password-reset/request` | | oui | oui | oui | oui |
| `POST /api/v1/auth/password-reset/verify` | | oui | oui | oui | oui |
| `POST /api/v1/auth/password-reset/confirm` | | oui | oui | oui | oui |
| `POST /api/v1/auth/passkeys/sign-in/options` | | oui | oui | oui | oui |
| `POST /api/v1/auth/passkeys/sign-in` | | oui | oui | oui | oui |
| `POST /api/v1/auth/passkeys/sign-up/options` | | oui | oui | oui | oui |
| `POST /api/v1/auth/passkeys/sign-up` | | oui | oui | oui | oui |

## Mon compte

Ces routes ne prennent l'identifiant d'aucun compte : elles agissent sur celui de la session. Personne ne peut donc y désigner le compte d'un autre. Un invité n'a pas de compte à gérer, seulement sa session.

| Route | Cas | Visiteur | Invité | Membre | Admin |
|---|---|---|---|---|---|
| `GET /api/v1/users/me/assistant-connections` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/logout` | | 401 | oui | oui | oui |
| `DELETE /api/v1/auth/me/identities/{provider}` | | 401 | 403 | oui | oui |
| `GET /api/v1/auth/me` | | 401 | oui | oui | oui |
| `PATCH /api/v1/auth/me` | | 401 | 403 | oui | oui |
| `PATCH /api/v1/auth/me/password` | | 401 | 403 | oui | oui |
| `GET /api/v1/auth/me/export` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/auth/me` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/email-verification` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/email-change` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/email-change/resend` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/auth/me/email-change` | | 401 | 403 | oui | oui |
| `POST /api/v1/idea-suggestions` | | 401 | 403 | oui | oui |
| `POST /api/v1/letterboxd/sync` | | 401 | 403 | oui | oui |
| `POST /api/v1/letterboxd/confirm` | | 401 | 403 | oui | oui |
| `POST /api/v1/letterboxd/export/read` | | 401 | 403 | oui | oui |
| `POST /api/v1/letterboxd/export/import` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/letterboxd-import` | | 401 | 403 | oui | oui |
| `POST /api/v1/users/me/letterboxd-import/sync` | | 401 | 403 | oui | oui |
| `POST /api/v1/users/me/letterboxd-import/export` | | 401 | 403 | oui | oui |
| `POST /api/v1/notifications/subscriptions` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/notifications/subscriptions` | | 401 | 403 | oui | oui |
| `GET /api/v1/notifications/preferences` | | 401 | 403 | oui | oui |
| `PATCH /api/v1/notifications/preferences` | | 401 | 403 | oui | oui |
| `GET /api/v1/notifications/inbox` | | 401 | 403 | oui | oui |
| `GET /api/v1/notifications/inbox/unread-count` | | 401 | 403 | oui | oui |
| `POST /api/v1/notifications/inbox/read-all` | | 401 | 403 | oui | oui |
| `GET /api/v1/auth/me/passkeys` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/passkeys/options` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/passkeys` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/passkeys/prompt-snooze` | | 401 | 403 | oui | oui |
| `GET /api/v1/saved-lists` | | 401 | 403 | oui | oui |
| `POST /api/v1/saved-lists` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/two-factor/setup` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/two-factor` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/auth/me/two-factor` | | 401 | 403 | oui | oui |
| `POST /api/v1/auth/me/two-factor/backup-codes` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/search` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/handle-availability` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/watched-movies` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/proposed-movies` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/night-movies` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/following-watched-movies` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/year-reviews` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/year-reviews/{year}` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/event-templates` | | 401 | 403 | oui | oui |
| `POST /api/v1/users/me/event-templates` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/sessions` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/users/me/sessions/others` | | 401 | 403 | oui | oui |
| `POST /api/v1/users/me/favorites` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/users/me/favorites/{tmdbId}` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/popcorn-scores` | | 401 | 403 | oui | oui |
| `POST /api/v1/users/me/popcorn-scores` | | 401 | 403 | oui | oui |
| `PUT /api/v1/users/me/avatar-photo` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/users/me/avatar-photo` | | 401 | 403 | oui | oui |
| `GET /api/v1/users/me/avatar-frames` | | 401 | 403 | oui | oui |
| `PUT /api/v1/users/me/avatar-frame` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/users/me/avatar-frame` | | 401 | 403 | oui | oui |
| `PUT /api/v1/users/me/banner` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/users/me/banner` | | 401 | 403 | oui | oui |
| `PUT /api/v1/users/me/banner-photo` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/users/me/banner-photo` | | 401 | 403 | oui | oui |
| `POST /api/v1/watched` | | 401 | 403 | oui | oui |
| `GET /api/v1/watched/{tmdbId}` | | 401 | 403 | oui | oui |
| `PUT /api/v1/watched/{tmdbId}/rating` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/watched/{tmdbId}` | | 401 | 403 | oui | oui |
| `GET /api/v1/watchlist` | | 401 | 403 | oui | oui |
| `GET /api/v1/watchlist/availability` | | 401 | 403 | oui | oui |
| `POST /api/v1/watchlist` | | 401 | 403 | oui | oui |
| `DELETE /api/v1/watchlist/{tmdbId}` | | 401 | 403 | oui | oui |

## Ce qui appartient à un compte

La route porte l'identifiant d'un objet créé par le propriétaire. Un autre membre qui le devine reçoit la même réponse que si l'objet n'existait pas.

| Route | Cas | Visiteur | Invité | Membre | Propriétaire | Admin |
|---|---|---|---|---|---|---|
| `PUT /api/v1/users/me/event-templates/{templateId}` | | 401 | 403 | 404 | oui | 404 |
| `DELETE /api/v1/users/me/event-templates/{templateId}` | | 401 | 403 | 404 | oui | 404 |
| `DELETE /api/v1/users/me/sessions/{sessionId}` | | 401 | 403 | 404 | oui | 404 |
| `GET /api/v1/saved-lists/{id}` | | 401 | 403 | 404 | oui | 404 |
| `PATCH /api/v1/saved-lists/{id}` | | 401 | 403 | 404 | oui | 404 |
| `DELETE /api/v1/saved-lists/{id}` | | 401 | 403 | sans effet | oui | sans effet |
| `POST /api/v1/saved-lists/{id}/copy` | | 401 | 403 | 404 | oui | 404 |
| `PATCH /api/v1/auth/me/passkeys/{passkeyId}` | | 401 | 403 | 404 | oui | 404 |
| `DELETE /api/v1/auth/me/passkeys/{passkeyId}` | | 401 | 403 | 404 | oui | 404 |
| `DELETE /api/v1/users/me/assistant-connections/{connectionId}` | | 401 | 403 | 404 | oui | 404 |
| `POST /api/v1/notifications/inbox/{id}/read` | | 401 | 403 | sans effet | oui | sans effet |

## Profils

Le propriétaire est celui du profil demandé. Un profil privé répond `404` à tous sur son adresse publique, son propriétaire compris : lui passe par `/users/me`. Le profil d'un membre suspendu ne répond qu'à un administrateur ; ses listes publiques restent lisibles.

| Route | Cas | Visiteur | Invité | Membre | Propriétaire | Admin |
|---|---|---|---|---|---|---|
| `GET /api/v1/users/{handle}` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/stats` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/stats` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/stats` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/watched-movies` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/watched-movies` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/watched-movies` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/proposed-movies` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/proposed-movies` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/proposed-movies` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/watchlist` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/watchlist` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/watchlist` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/following` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/following` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/following` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/followers` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/followers` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/followers` | membre suspendu | 404 | 404 | 404 | 404 | oui |
| `GET /api/v1/users/{handle}/lists` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/lists` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/lists` | membre suspendu | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/lists/{listId}` | profil public | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/lists/{listId}` | profil privé | 404 | 404 | 404 | 404 | 404 |
| `GET /api/v1/users/{handle}/lists/{listId}` | membre suspendu | oui | oui | oui | oui | oui |
| `GET /api/v1/users/{handle}/lists/{listId}` | liste privée | 404 | 404 | 404 | 404 | 404 |
| `POST /api/v1/users/{handle}/lists/{listId}/copy` | profil public | 401 | 403 | oui | oui | oui |
| `POST /api/v1/users/{handle}/lists/{listId}/copy` | profil privé | 401 | 403 | 404 | 404 | 404 |
| `POST /api/v1/users/{handle}/photo-reports` | | 401 | 403 | oui | 400 | oui |
| `POST /api/v1/users/{handle}/follow` | | 401 | 403 | oui | 400 | oui |
| `DELETE /api/v1/users/{handle}/follow` | | 401 | 403 | oui | sans effet | oui |

## Soirées

Un membre est ici connecté mais absent de la soirée. Une soirée se lit avec son lien, sans compte. « Pour un autre » veut dire envoyer l'identifiant de participant de quelqu'un d'autre : personne ne le peut, l'hôte compris. L'administrateur n'a aucun droit sur la soirée d'autrui. Les routes qui répondent `403` au visiteur, et non `401`, cherchent l'hôte dans la session au lieu d'en exiger une.

| Route | Cas | Visiteur | Invité | Membre | Invité participant | Participant | Co-hôte | Hôte | Admin |
|---|---|---|---|---|---|---|---|---|---|
| `POST /api/v1/events` | | 401 | 403 | oui | 403 | oui | oui | oui | oui |
| `GET /api/v1/events/mine` | | 401 | 403 | oui | 403 | oui | oui | oui | oui |
| `GET /api/v1/events/limits` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `GET /api/v1/events/slug/{slug}` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `GET /api/v1/events/{slug}/config` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `GET /api/v1/events/{slug}/calendar.ics` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `GET /api/v1/events/{slug}/stream` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `GET /api/v1/events/{slug}/movies` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `GET /api/v1/events/{slug}/watchers` | | oui | oui | oui | oui | oui | oui | oui | oui |
| `POST /api/v1/events/{slug}/guest-join` | | oui | 409 | 409 | 409 | 409 | 409 | 409 | 409 |
| `POST /api/v1/events/{slug}/join` | | 401 | oui | oui | oui | oui | oui | oui | oui |
| `PUT /api/v1/events/{slug}/presence` | | 401 | 404 | 404 | oui | oui | oui | oui | 404 |
| `PUT /api/v1/events/{slug}/rating-prompt` | | 401 | 404 | 404 | oui | oui | oui | oui | 404 |
| `PATCH /api/v1/events/{slug}/config` | réglages | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `PATCH /api/v1/events/{slug}/config` | groupe de la soirée | 403 | 403 | 403 | 403 | 403 | 403 | oui | 403 |
| `POST /api/v1/events/{slug}/wheel` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `POST /api/v1/events/{slug}/wheel/announce` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/wheel` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `POST /api/v1/events/{slug}/winner` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/winners/{movieId}` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `POST /api/v1/events/{slug}/close` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/participants/{participantId}` | pour soi | 403 | 403 | 403 | oui | oui | oui | 409 | 403 |
| `DELETE /api/v1/events/{slug}/participants/{participantId}` | un participant | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/participants/{participantId}` | un co-hôte | 403 | 403 | 403 | 403 | 403 | 403 | oui | 403 |
| `DELETE /api/v1/events/{slug}/removed-people/{userId}` | | 403 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `PUT /api/v1/events/{slug}/co-hosts/{participantId}` | | 401 | 403 | 403 | 403 | 403 | 403 | oui | 403 |
| `DELETE /api/v1/events/{slug}/co-hosts/{participantId}` | | 401 | 403 | 403 | 403 | 403 | 403 | oui | 403 |
| `GET /api/v1/events/{slug}/invitations/eligible-follows` | | 401 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `POST /api/v1/events/{slug}/invitations` | | 401 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}` | | 401 | 403 | 403 | 403 | 403 | 403 | oui | 403 |
| `POST /api/v1/events/{slug}/movies` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `POST /api/v1/events/{slug}/movies` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}` | son film | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}` | le film d'un autre | 401 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/note` | son film | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/note` | le film d'un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/note` | son film | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/note` | le film d'un autre | 401 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/wheel-exclusion` | | 401 | 403 | 403 | 403 | 403 | oui | oui | 403 |
| `POST /api/v1/events/{slug}/movies/{movieId}/vote` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `POST /api/v1/events/{slug}/movies/{movieId}/vote` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/vote` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/vote` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `POST /api/v1/events/{slug}/movies/{movieId}/seen` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `POST /api/v1/events/{slug}/movies/{movieId}/seen` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/seen` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/seen` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/reactions` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/reactions` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/reactions` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/reactions` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/rating` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `PUT /api/v1/events/{slug}/movies/{movieId}/rating` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/rating` | pour soi | 401 | 403 | 403 | oui | oui | oui | oui | 403 |
| `DELETE /api/v1/events/{slug}/movies/{movieId}/rating` | pour un autre | 401 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |

## Groupes d'amis

Un groupe n'existe pas pour qui n'en est pas membre : tout y répond `404`, y compris au convié qui n'a pas encore accepté. Un sondage appartient à son auteur ; le créateur du groupe n'en hérite que si l'auteur est parti.

| Route | Cas | Visiteur | Invité | Membre | Convié | Membre admis | Créateur | Admin |
|---|---|---|---|---|---|---|---|---|
| `GET /api/v1/groups` | | 401 | 403 | oui | oui | oui | oui | oui |
| `POST /api/v1/groups` | | 401 | 403 | oui | oui | oui | oui | oui |
| `GET /api/v1/groups/{id}` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `PATCH /api/v1/groups/{id}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/groups/{id}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `GET /api/v1/groups/{id}/ranking` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/year-reviews` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/year-reviews/{year}` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/watchlist` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/shared-wishes` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/watchlist/availability` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `POST /api/v1/groups/{id}/year-reviews/{year}/share` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `DELETE /api/v1/groups/{id}/year-reviews/{year}/share` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/watchlists` | | 401 | 403 | oui | oui | oui | oui | oui |
| `POST /api/v1/groups/{id}/watchlist/items` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `DELETE /api/v1/groups/{id}/watchlist/items/{tmdbId}` | son film | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `DELETE /api/v1/groups/{id}/watchlist/items/{tmdbId}` | le film d'un autre | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/groups/{id}/availability-poll` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `PATCH /api/v1/groups/{id}/availability-poll/{pollId}` | son sondage | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `PATCH /api/v1/groups/{id}/availability-poll/{pollId}` | le sondage d'un autre | 401 | 403 | 404 | 404 | 403 | 403 | 404 |
| `PATCH /api/v1/groups/{id}/availability-poll/{pollId}` | le sondage d'un membre parti | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/groups/{id}/availability-poll/{pollId}` | son sondage | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `DELETE /api/v1/groups/{id}/availability-poll/{pollId}` | le sondage d'un autre | 401 | 403 | 404 | 404 | 403 | 403 | 404 |
| `DELETE /api/v1/groups/{id}/availability-poll/{pollId}` | le sondage d'un membre parti | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `PUT /api/v1/groups/{id}/availability-poll/{pollId}/answers/{slotId}` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `DELETE /api/v1/groups/{id}/availability-poll/{pollId}/answers/{slotId}` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/members` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/groups/{id}/invitable` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/groups/{id}/invitations` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/groups/{id}/invitations/{userId}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/groups/{id}/invitation/accept` | | 401 | 403 | 404 | oui | sans effet | sans effet | 404 |
| `POST /api/v1/groups/{id}/invitation/decline` | | 401 | 403 | sans effet | oui | sans effet | sans effet | sans effet |
| `DELETE /api/v1/groups/{id}/members/{userId}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/groups/{id}/leave` | | 401 | 403 | 404 | 404 | oui | 409 | 404 |
| `POST /api/v1/groups/{id}/invite-link` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/groups/{id}/invite-link` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `GET /api/v1/groups/join/{token}` | | oui | oui | oui | oui | oui | oui | oui |
| `POST /api/v1/groups/join/{token}` | | 401 | 403 | oui | oui | sans effet | sans effet | oui |

## Listes de films

Mêmes règles que les groupes, à une différence près : dans une liste partagée, tout membre admis peut retirer le film ajouté par un autre.

| Route | Cas | Visiteur | Invité | Membre | Convié | Membre admis | Créateur | Admin |
|---|---|---|---|---|---|---|---|---|
| `GET /api/v1/lists` | | 401 | 403 | oui | oui | oui | oui | oui |
| `POST /api/v1/lists` | | 401 | 403 | oui | oui | oui | oui | oui |
| `GET /api/v1/lists/{id}` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `PATCH /api/v1/lists/{id}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/lists/{id}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/lists/{id}/items` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `DELETE /api/v1/lists/{id}/items/{tmdbId}` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/lists/{id}/members` | | 401 | 403 | 404 | 404 | oui | oui | 404 |
| `GET /api/v1/lists/{id}/invitable` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/lists/{id}/invitations` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/lists/{id}/invitations/{userId}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/lists/{id}/invitation/accept` | | 401 | 403 | 404 | oui | sans effet | sans effet | 404 |
| `POST /api/v1/lists/{id}/invitation/decline` | | 401 | 403 | sans effet | oui | sans effet | sans effet | sans effet |
| `DELETE /api/v1/lists/{id}/members/{userId}` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `POST /api/v1/lists/{id}/leave` | | 401 | 403 | 404 | 404 | oui | 409 | 404 |
| `POST /api/v1/lists/{id}/invite-link` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `DELETE /api/v1/lists/{id}/invite-link` | | 401 | 403 | 404 | 404 | 403 | oui | 404 |
| `GET /api/v1/lists/join/{token}` | | oui | oui | oui | oui | oui | oui | oui |
| `POST /api/v1/lists/join/{token}` | | 401 | 403 | oui | oui | sans effet | sans effet | oui |

## Console d'administration

La console répond `404` à qui n'est pas administrateur, pour ne pas révéler qu'elle existe. Un administrateur connecté sans passkey reçoit `403`.

| Route | Cas | Visiteur | Invité | Membre | Admin sans passkey | Admin |
|---|---|---|---|---|---|---|
| `GET /api/v1/admin/session` | | 404 | 404 | 404 | 403 | oui |
| `GET /api/v1/admin/usage` | | 404 | 404 | 404 | 403 | oui |
| `GET /api/v1/admin/audit` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/accounts/search` | | 404 | 404 | 404 | 403 | oui |
| `GET /api/v1/admin/reports` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/reports/{id}/remove` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/reports/{id}/dismiss` | | 404 | 404 | 404 | 403 | oui |
| `GET /api/v1/admin/notifications/failed` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/notifications/{id}/resend` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/notifications/{id}/dismiss` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/accounts/{id}/suspend` | | 404 | 404 | 404 | 403 | oui |
| `POST /api/v1/admin/accounts/{id}/reactivate` | | 404 | 404 | 404 | 403 | oui |

## Services signés

Appelés par des machines : Ko-fi avec son jeton, Cloud Scheduler et Cloud Tasks avec leur jeton OIDC. Une session, même d'administrateur, n'y donne aucun droit.

| Route | Cas | Visiteur | Invité | Membre | Admin | Service signé |
|---|---|---|---|---|---|---|
| `POST /api/v1/webhooks/kofi` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/event-reminders` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/recurring-events` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/finished-events` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/warm-catalog` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/service-status` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/rating-reminders` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/notification-outbox` | | 401 | 401 | 401 | 401 | oui |
| `POST /api/v1/scheduler/letterboxd-import-steps` | | 401 | 401 | 401 | 401 | oui |

## Assistants

Un assistant agit avec le jeton que le membre lui a accordé, en lecture seule ou avec les actions. Ce jeton n'ouvre que `/mcp`, et la session d'un membre ne l'ouvre pas. « Depuis un autre navigateur » veut dire que la demande a été ouverte ailleurs : on peut la lire (nom de l'assistant et droits demandés), pas y répondre.

| Route | Cas | Visiteur | Invité | Membre | Admin | Assistant en lecture | Assistant en action |
|---|---|---|---|---|---|---|---|
| `GET /.well-known/oauth-protected-resource` | | oui | oui | oui | oui | oui | oui |
| `GET /.well-known/oauth-protected-resource/mcp` | | oui | oui | oui | oui | oui | oui |
| `GET /.well-known/oauth-authorization-server` | | oui | oui | oui | oui | oui | oui |
| `GET /oauth/authorize` | | oui | oui | oui | oui | oui | oui |
| `POST /oauth/revoke` | | oui | oui | oui | oui | oui | oui |
| `POST /oauth/token` | avec un code valide | oui | oui | oui | oui | oui | oui |
| `POST /oauth/token` | sans code valide | 400 | 400 | 400 | 400 | 400 | 400 |
| `GET /api/v1/assistant-authorizations/{requestId}` | depuis le navigateur qui a demandé | 401 | 403 | oui | oui | 401 | 401 |
| `GET /api/v1/assistant-authorizations/{requestId}` | depuis un autre navigateur | 401 | 403 | oui | oui | 401 | 401 |
| `POST /api/v1/assistant-authorizations/{requestId}/approve` | depuis le navigateur qui a demandé | 401 | 403 | oui | oui | 401 | 401 |
| `POST /api/v1/assistant-authorizations/{requestId}/approve` | depuis un autre navigateur | 401 | 403 | 403 | 403 | 401 | 401 |
| `POST /api/v1/assistant-authorizations/{requestId}/deny` | depuis le navigateur qui a demandé | 401 | 403 | oui | oui | 401 | 401 |
| `POST /api/v1/assistant-authorizations/{requestId}/deny` | depuis un autre navigateur | 401 | 403 | 403 | 403 | 401 | 401 |
| `POST /mcp` | lire | 401 | 401 | 401 | 401 | oui | oui |
| `POST /mcp` | agir | 401 | 401 | 401 | 401 | 403 | oui |
