---
paths:
  - "apps/api-dotnet/MoviePicker.Api.Application/**/*.cs"
  - "apps/api-dotnet/**/UseCases/**/*.cs"
  - "apps/api-dotnet/**/Persistence/**/*.cs"
  - "apps/api-dotnet/**/*Mongo*.cs"
---

# Écritures en base

## Transactions

- Des écritures qui doivent être tout ou rien passent par `IUnitOfWork.ExecuteAsync`. Un repository prend `MongoCollectionFactory`, pas `IMongoDatabase`, sinon il sort de la transaction.
- **Ne jamais intercepter une erreur Mongo dans le délégué** : la transaction est déjà annulée côté serveur, et le pilote rejoue le délégué jusqu'à épuiser ses 15 secondes. Un conflit attendu se lit avant d'écrire, ou sort du délégué en exception métier (modèle : `JoinEventHandler`).

## Versions optimistes

`Event` et `User` portent `Version`. `UpdateAsync` refuse une version dépassée (`concurrent_update`, 409). Réécrire l'entité rendue par le dernier `UpdateAsync`, jamais une copie lue avant. Un `$set` ciblé incrémente aussi la version.

## Adresses e-mail

`users.email`, `users.pendingEmail` et `users.identities[].email` s'écrivent aussi scellés, sous une clé par compte (`account_keys`, [ADR 0017](../../docs/adr/0017-chiffrer-les-adresses-par-compte.md)). Passer par `IUserRepository`, ou par `UserEmailSealing` dans un adaptateur Mongo : une adresse écrite, lue ou filtrée à côté resterait en clair, ou ne serait plus trouvée une fois le clair effacé. Un nouveau champ qui porte une adresse se scelle de même. Une clé de compte ne se garde jamais en mémoire : lue dans une transaction annulée, elle scellerait une adresse que plus rien n'ouvre.

## Plafond compté puis écrit

« Au plus N participants, votes ou propositions » : sous `ExecuteAsync`, appeler d'abord `IEventRepository.LockForWriteAsync(eventId)`, puis relire et compter. Deux transactions concurrentes entrent alors en conflit et la seconde recompte. Modèles : `JoinEventHandler`, `AddMovieHandler`, `VoteMovieHandler`.

## `writeSeq` et la vue de la soirée

L'`ETag` des lectures d'une soirée et le flux temps réel dépendent de `writeSeq`. `UpdateAsync` et `LockForWriteAsync` l'incrémentent. Tout autre handler qui écrit dans `movies`, `votes`, `participants`, `seen_marks`, `movie_reactions` ou `movie_ratings` appelle `IEventRepository.MarkChangedAsync(eventId)` après son écriture, sinon les clients gardent l'ancienne vue.

`check:architecture` juge le fichier entier : un second chemin d'écriture sans l'appel lui échappe. Le test du handler vérifie donc l'appel. Ne jamais écrire `writeSeq` depuis l'entité : une copie ancienne le ferait reculer.

## Cascades et audience

- Les enfants d'une soirée ne se purgent que par `EventChildData`. Supprimer une soirée purge ses intentions de notification en attente avant d'écrire l'annonce de suppression.
- `PersistedReferenceInventoryTests` refuse un champ `EventId`, `MovieId`, `ParticipantId` ou de compte qui n'est ni purgé, ni effacé et exporté avec le compte, ni exempté avec sa raison : une collection nouvelle s'y déclare dans le même commit.
- Prévenir les participants passe par `EventAudienceNotifier`, une outbox. Écrire l'intention (`QueueForParticipantsAsync`, `QueueForUsersAsync`) dans la même transaction que l'écriture métier, envoyer (`SendAsync`) après. Ce qui passe par `ISharedQuota` ou lit hors transaction se prépare avant le délégué. Un envoi raté est repris par `NotificationOutboxPass`, puis abandonné après six essais ou 24 heures : l'entrée reste 30 jours en échec (`failedAt`, index TTL `notification_outbox_failedAt_ttl`) et se relance ou s'écarte depuis la console d'administration (`docs/runbook-admin.md`). Une relance garde `DeliveredUserIds`.
- Une clé de déduplication de notification qui change de forme continue de lire l'ancienne, bornée à la fenêtre en cours (`WasClaimedSinceAsync`), sinon un déploiement renvoie un rappel déjà parti.

## Index

Un index s'ajoute dans `MongoIndexInitializer` et dans la liste de `MongoIndexInventoryTests` ; un index retiré passe par `DropIfExists`. Des expirations (sessions, jetons, limites de débit, appareils connus, comptes invités) n'existent que dans ces index. `MongoUserRepository` reconnaît un conflit au nom de l'index : le renommer change l'erreur rendue au front.
