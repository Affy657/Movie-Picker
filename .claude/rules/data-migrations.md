---
paths:
  - "apps/api-dotnet/**/Migrations/**"
  - "apps/api-dotnet/**/*DataProtection*.cs"
  - "apps/api-dotnet/**/*AesGcm*.cs"
  - "scripts/{removal-schedule.json,removal-dates.mjs,check-removal-schedule.mjs,check-contract-compat.mjs}"
---

# Migrations de données

Une correction de données est une classe `IDataMigration` de `Infrastructure/Migrations/`, à identifiant daté, enregistrée dans `DataMigrationServiceCollectionExtensions`. `DataMigrationRunner` l'applique une fois au démarrage et la consigne dans la collection `migrations`.

- **Idempotente** : le bail d'une instance dure 30 minutes, une migration plus longue ou interrompue peut tourner deux fois.
- **Par lots** : `BackfillSteps.RunBatchesAsync`, puis `outcome.Completed(Id)`. Un seul élément en échec, et elle reprend au démarrage suivant sur ce qui reste.
- **Compatible** : elle tourne pendant que la révision précédente sert sur la même base. Elle ajoute ; elle ne supprime, ne renomme ni ne change le sens d'un champ que cette révision lit.
- **Répétable** (`IRepeatableDataMigration`) quand l'ancienne révision continue d'écrire l'ancienne forme : jouée à chaque démarrage, jamais consignée. Son filtre ne vise que les documents à réécrire.

Les données ne reviennent pas en arrière avec le code : `docs/runbook-mongodb-restore.md`.

## Échéancier des retraits

`check:removal-schedule` échoue le jour où une chose datée peut partir, et dit quoi retirer.

- **Migrations** : aucune ligne à écrire. La date se déduit de l'identifiant et de la rétention des sauvegardes décrite dans Terraform, parce qu'une sauvegarde plus ancienne restaurée aurait encore besoin de la migration. Le jour venu, lire son `appliedAt` en production, en lecture seule : s'il repousse la date, l'inscrire sous `migrationAppliedAt`, sinon supprimer la migration, ses méthodes de port, leurs implémentations et leurs tests.
- **Le reste** : une ligne de `scripts/removal-schedule.json` avec `what`, `why`, `after` (`date`, `release` et `days`, ou `firstReleaseAfter` et `days`) et `exists`. Ce qui est gardé pour l'ancien front part 30 jours après la mise en production de la version qui cesse d'en dépendre.

## Trousseau de clés

Les clés Data Protection sont chiffrées en base et nomment leur déchiffreur : `MoviePicker.Api.Infrastructure.Security.AesGcmXmlDecryptor` ne se renomme ni ne se déplace, sinon plus aucune session ni aucun secret de double authentification ne s'ouvre. Une révision antérieure à la 1.69.1 ne lit pas ce trousseau.
