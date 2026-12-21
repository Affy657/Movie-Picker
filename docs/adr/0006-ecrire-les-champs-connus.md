# 0006 Écrire les champs connus plutôt que remplacer le document

- Statut : Acceptée
- Date : 2026-09-15

## Contexte

Pendant un déploiement, deux révisions de l'API écrivent dans la même base : la nouvelle démarre sans trafic pendant que l'ancienne sert encore, et un retour arrière ramène une révision plus ancienne sur des documents écrits par une plus récente. Une révision ne connaît pas les champs ajoutés après elle. Avec `ReplaceOne`, la V1.5 effaçait les gagnants, la récurrence et les modèles de soirée écrits par la V1.6 à sa première écriture.

## Décision

`MongoEventRepository.UpdateAsync` et `MongoUserRepository.UpdateAsync` passent par `KnownFieldsUpdate.From(doc)`, un pipeline d'agrégation qui pose (`$set`, valeurs sous `$literal`) les champs que la révision connaît et retire (`$unset`) ceux qu'elle sait vides, sans jamais remplacer le document. Tous les documents stockés portent `BsonIgnoreExtraElements`, vérifié pour chaque classe `*Document` par `MongoDocumentCompatibilityTests`.

## Alternatives écartées

- **`ReplaceOneAsync`** : simple, mais rend chaque retour arrière destructif sans qu'aucun test d'API ne le voie.
- **Des `$set` en chemins pointés** : échouent quand le parent vaut `null`, et une valeur commençant par `$` serait lue comme une expression.

## Conséquences

- `RepositoryContractTests` garde les deux sens : un champ écrit par une version plus récente survit, un champ optionnel vidé disparaît du document.
- Les tableaux (`winners`, `favorites`) se réécrivent en entier : un champ inconnu dans un élément de tableau reste perdu.
- `writeSeq` est exclu des champs copiés et incrémenté dans le pipeline, pour qu'une copie lue avant une autre écriture ne le fasse jamais reculer.
