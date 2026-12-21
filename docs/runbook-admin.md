# Runbook : console d'administration

La console d'administration est un jeu de routes sous `/api/v1/admin` (`AdminController`) que seuls les comptes nommés administrateurs peuvent appeler. Elle ne sert pour l'instant qu'à lire : les chiffres d'usage (`GET /admin/usage`), la liste des comptes (`GET /admin/accounts`), le journal d'administration (`GET /admin/audit`) et l'état de la session (`GET /admin/session`). La liste des comptes ne rend jamais une adresse entière (`maskedEmail`, par `EmailMasking`), ni hachage, double authentification, passkey, identifiant d'un fournisseur, appareil ou adresse IP ; une recherche qui contient un `@` après le premier caractère cherche une adresse exacte, que la réponse ne répète pas. Sa date de dernière visite (`lastSeenAt`) est la plus récente de trois traces : la dernière requête d'une session encore conservée (`auth_sessions`, notée au plus une fois par heure), la dernière connexion d'un appareil connu (`known_devices`) et, pour un invité, son dernier renouvellement (`guestExpiresAt` moins les 90 jours de conservation) ; un compte déconnecté depuis longtemps sur un appareil oublié n'en a donc plus. Ce runbook dit comment nommer un administrateur, ce qui se passe quand l'accès est refusé, comment reprendre la main si la passkey est perdue et comment vérifier le journal. La décision et ses raisons sont dans l'[ADR 0014](adr/0014-console-d-administration.md).

## Qui entre, et comment

Une requête vers la console passe cinq contrôles, dans cet ordre :

1. **Une session du site.** Seul le cookie de session compte (`AuthPolicies.Admin`, schéma de cookie seul) : un jeton d'assistant (connexion Claude) ou une session invitée ne sont pas des sessions d'administrateur.
2. **Un compte nommé.** L'identifiant du compte doit figurer dans `ADMIN_USER_IDS`. Sinon, la console répond exactement comme une route qui n'existe pas : 404, même corps (`AdminAuthorizationResultHandler`). Un visiteur, un membre ou un assistant ne peut donc pas savoir qu'elle existe.
3. **Une requête du site lui-même.** Une requête dont l'en-tête `Sec-Fetch-Site` vaut autre chose que `same-origin`, `same-site` ou `none` est refusée en 403 `forbidden` (`AdminConsoleGateFilter`) : un autre site ne peut pas faire agir le navigateur d'un administrateur.
4. **Une session ouverte par passkey.** La session porte la méthode qui l'a ouverte (`mp:auth_method`, posée par `CookieSignIn`) ; tout autre méthode (mot de passe, Google, GitHub, ou une session ouverte avant la version qui pose cette marque) reçoit 403 `admin_passkey_required`, et le refus s'inscrit au journal (`console_access_denied`, avec la méthode en motif).
5. **Une connexion récente pour écrire.** Les futures actions d'écriture (marquées `[AdminWrite]`) demanderont une connexion de moins de dix minutes (`RecentAuthentication`) ; `GET /admin/session` dit jusqu'à quand la session peut écrire (`writableUntil`, `null` passé ce délai). La lecture n'est pas concernée.

La console est plafonnée à 60 lectures par minute et par compte (`admin-read`). Lire les chiffres ou le journal ne s'inscrit pas au journal.

## Nommer un administrateur

La liste ne s'écrit jamais dans le dépôt. Elle vit dans une variable GitHub de chaque environnement de déploiement, que `deploy.yml` transmet à la révision Cloud Run.

1. Relever l'identifiant du compte : connecté sur le site, ouvrir `https://www.movie-picker.fr/api/v1/auth/me` (`https://staging.movie-picker.fr/api/v1/auth/me` en recette) et copier `userId`, 24 caractères hexadécimaux en minuscules. Les comptes de recette et de production sont distincts : l'identifiant n'est pas le même d'une étape à l'autre.
2. Dans GitHub, `Settings / Environments / production / Environment variables`, créer ou modifier `ADMIN_USER_IDS`. Plusieurs comptes se séparent par des virgules, sans espace. Même geste dans l'environnement `staging` pour la recette.
3. Redéployer l'étape : la valeur n'est lue qu'au démarrage d'une révision. `gh workflow run deploy.yml --ref master -f stage=staging -f target=all`, puis la même commande avec `-f stage=production` une fois la recette vérifiée (règles de `AGENTS.md`, section Workflow).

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

La console ne connaît pas d'autre porte que la passkey, c'est voulu. Si l'appareil qui la portait est perdu :

1. se connecter au compte par une autre méthode (mot de passe, Google, GitHub) ; si la double authentification est active, elle reste demandée ;
2. retirer la passkey perdue depuis les réglages de sécurité et en enregistrer une nouvelle ;
3. se déconnecter, puis se reconnecter avec la nouvelle passkey.

Si le compte lui-même est inaccessible, nommer temporairement un autre compte (section précédente), régler l'accès au premier, puis retirer le compte de secours de la variable et redéployer. Le journal garde la trace des refus de l'un et de l'autre.

## Vérifier le journal

Le journal (`admin_audit` dans MongoDB) est une chaîne : chaque entrée porte son numéro (`seq`), sa date, l'auteur, l'action (liste fermée, `AdminAction`), la cible et le motif éventuels, l'identifiant de trace de la requête, l'empreinte de l'entrée précédente et sa propre empreinte SHA-256 (`AdminAuditChain.HashOf`). Le document `admin_audit_head` garde le dernier numéro et la dernière empreinte ; une entrée s'écrit dans la même transaction que l'action qu'elle décrit.

`GET /api/v1/admin/audit` rend une page d'entrées, des plus récentes aux plus anciennes (`limit`, 20 par défaut et 100 au plus, puis `before=<nextBefore>` pour la page suivante), et l'état de la chaîne entière : `chain` vaut `intact` ou `broken`, et `brokenAtSeq` donne la première entrée en défaut. La vérification part de la plus ancienne entrée conservée et contrôle chaque empreinte, chaque lien vers l'entrée précédente, l'absence de trou dans la numérotation et l'accord du dernier maillon avec la tête. Une entrée modifiée, supprimée ou insérée dans la base casse la chaîne.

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
