# 0005 Concurrence par versions optimistes et compteur d'écriture

- Statut : Acceptée
- Date : 2026-09-15, compteur `writeSeq` et réponses 304 de la vue soirée

## Contexte

Une soirée est éditée par plusieurs personnes à la fois : l'hôte change un réglage pendant que les invités votent, proposent des films et rejoignent. Certaines règles sont des plafonds (au plus N participants, N votes, N propositions) qu'une écriture concurrente ne doit jamais dépasser. Et les clients relisent la soirée en continu.

## Décision

- **Versions optimistes** : `Event` et `User` portent un champ `Version`. `UpdateAsync` n'écrit que si la version lue est encore celle de la base, sinon `ConflictException` (`concurrent_update`, 409).
- **Plafonds comptés sous verrou** : sous `IUnitOfWork.ExecuteAsync`, le handler appelle d'abord `IEventRepository.LockForWriteAsync`, un `$inc` sur `writeSeq` qui met deux transactions concurrentes en conflit d'écriture ; MongoDB rejoue la seconde, qui recompte (`JoinEventHandler`, `AddMovieHandler`, `VoteMovieHandler`, `MarkAsSeenHandler`).
- **Un compteur exhaustif** : toute écriture qui change la vue d'une soirée fait avancer `writeSeq`, directement ou par `MarkChangedAsync`. La vue soirée répond avec un `ETag` qui en dérive, et 304 sans relire les films quand rien n'a bougé.

## Alternatives écartées

- **Verrou pessimiste ou file par soirée** : un état en mémoire qu'une plateforme sans état comme Cloud Run ne garantit pas d'une requête à l'autre.
- **Dernier qui écrit gagne** : un réglage de l'hôte effacé par un vote concurrent, et des plafonds dépassés.

## Conséquences

- `EventCapacityRaceTests` lance des inscriptions, propositions et votes simultanés contre une vraie MongoDB et vérifie qu'aucun plafond n'est dépassé.
- Aucune erreur MongoDB ne doit être interceptée sous une transaction : le pilote rejouerait le délégué jusqu'à épuiser son budget de 15 s (`AGENTS.md`, section « Écritures multi-documents »).
- `check:architecture` refuse un fichier d'`Application/` qui écrit dans les collections d'une soirée sans faire avancer `writeSeq`.
