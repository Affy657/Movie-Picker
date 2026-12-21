# 0014 Console d'administration réservée aux passkeys, journal chaîné ancré dans Cloud Logging

- Statut : Acceptée
- Date : 2026-12-21, première tranche de la console d'administration

## Contexte

Jusqu'ici, aucun rôle d'administrateur n'existait : les chiffres d'usage se lisaient depuis le poste (`pnpm run usage`, accès direct à la base de production) et la modération se faisait par une commande (`pnpm run photo:remove`). La console d'administration ramène ces gestes dans l'application, ce qui ouvre une surface nouvelle : un compte qui peut lire des chiffres sur tous les comptes, et bientôt retirer une photo, suspendre un compte ou fermer ses sessions. Le projet compte un seul administrateur, avec une session de 30 jours sur ses appareils, et la même base sert toutes les révisions.

Trois risques dominent : qu'un compte ordinaire découvre ou atteigne la console, qu'un mot de passe volé ou une session dérobée suffise à y entrer, et qu'un geste d'administration (ou son effacement) ne laisse aucune trace fiable.

## Décision

- **Un seul rôle, hors de la base.** Les administrateurs sont les identifiants de `ADMIN_USER_IDS`, variable des environnements GitHub `production` et `staging` que `deploy.yml` transmet à la révision (`ConfiguredAdminDirectory`). Aucune écriture dans la base ne peut nommer un administrateur.
- **Une console invisible.** Toute route sous `/api/v1/admin` porte la politique `admin` (`AuthPolicies.Admin`), qui n'accepte que le cookie de session du site, jamais un jeton d'assistant ni une session invitée, et refuse un compte non nommé par un 404 identique à celui d'une route inconnue (`AdminAuthorizationResultHandler`). Un test de réflexion refuse une action de `AdminController` sans cette politique.
- **Une session ouverte par passkey.** `CookieSignIn` inscrit dans la session la méthode qui l'a ouverte (`mp:auth_method`) ; `AdminConsoleGateFilter` refuse toute autre méthode par 403 `admin_passkey_required` et inscrit le refus au journal. Les écritures à venir (`[AdminWrite]`, corps JSON obligatoire) demanderont en plus une connexion de moins de dix minutes (`RecentAuthentication`).
- **Pas de requête venue d'ailleurs.** Le même filtre refuse une requête dont `Sec-Fetch-Site` n'est ni `same-origin`, ni `same-site`, ni `none`. Avec le cookie `SameSite=Lax` et le corps JSON des écritures, cela ferme la falsification de requête sans jeton supplémentaire.
- **Un journal chaîné.** Chaque geste s'inscrit dans `admin_audit`, dans la même transaction que l'action (`AdminAuditJournal`, `IUnitOfWork`) : numéro, date, auteur, action d'une liste fermée, cible et motif, trace de la requête, empreinte de l'entrée précédente et empreinte SHA-256 de l'entrée sur une sérialisation canonique (`AdminAuditChain`). Le document `admin_audit_head` garde le dernier maillon ; deux ajouts concurrents se rencontrent sur lui et le pilote rejoue le second. `GET /admin/audit` vérifie la chaîne entière à chaque lecture.
- **Une ancre hors de la base.** Après chaque validation, l'API écrit une ligne `AdminAudit seq=… action=… hash=…` dans ses journaux, que le sink `admin-audit-anchors` recopie dans le bucket de journaux `audit`, gardé 400 jours comme les entrées (index TTL `admin_audit_at_ttl`).

## Alternatives écartées

- **Un rôle stocké sur le compte** (`users.roles`) : nommer un administrateur deviendrait une écriture en base, donc à la portée de toute faille d'écriture ou d'une restauration de sauvegarde. Une variable d'environnement par étape ne s'atteint que par le dépôt GitHub et un redéploiement.
- **Le mot de passe et la double authentification** : un code TOTP s'hameçonne en temps réel, une passkey est liée au domaine. Exiger la passkey ne coûte rien à un administrateur unique qui en a déjà une.
- **Un 403 pour un compte non nommé** : il confirmerait l'existence de la console à quiconque la cherche.
- **Un jeton anti-falsification** : l'API ne sert que du JSON à son propre site, et `Sec-Fetch-Site` est envoyé par tous les navigateurs du plancher ; un jeton demanderait un aller-retour et un état de plus pour la même garantie.
- **Un journal simple, sans chaîne** : une entrée effacée ou retouchée dans la base ne laisserait aucune trace. Un service de journal infalsifiable externe (registre signé, stockage WORM) serait disproportionné pour un administrateur ; Cloud Logging, déjà en place et hors de portée des identifiants de la base, suffit comme témoin.

## Conséquences

- Nommer ou retirer un administrateur demande un redéploiement de l'étape ([`runbook-admin.md`](../runbook-admin.md)).
- Perdre sa passkey ferme la console jusqu'à l'enregistrement d'une nouvelle, depuis une session ouverte autrement : c'est la procédure de bris de glace du runbook.
- La vérification faite par l'API ne voit pas une réécriture complète de la chaîne et de sa tête par quelqu'un qui tient la base : seule la comparaison avec les ancres de Cloud Logging la révèle, et elle se fait à la main.
- Les entrées survivent à la suppression du compte qu'elles citent, 400 jours au plus : ce sont des traces de sécurité, déclarées comme telles dans `PersistedReferenceInventoryTests`.
- Chaque refus faute de passkey écrit une entrée : la console est plafonnée à 60 lectures par minute et par compte (`admin-read`), ce qui borne aussi le journal.
