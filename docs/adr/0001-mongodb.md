# 0001 MongoDB plutôt qu'une base relationnelle

- Statut : Acceptée
- Date : 2026-02-27, première version publiée

## Contexte

Le cœur du produit est la soirée : un document qui gagne un champ à presque chaque fonctionnalité (récurrence, co-hôtes, thème imposé, gagnants multiples, groupe d'amis). Le projet est tenu par une seule personne, qui livre en flux continu, souvent plusieurs versions par jour.

## Décision

MongoDB Atlas, lu et écrit par le pilote officiel, sans ORM. Chaque collection a sa classe `*Document` dans `Infrastructure/Persistence/Mongo/`, traduite vers les entités du domaine par l'adaptateur. Les écritures qui doivent être tout-ou-rien passent par `IUnitOfWork` (transactions sur un replica set, `MongoUnitOfWork`). Les index sont décrits dans `MongoIndexInitializer` et comparés à une liste attendue par `MongoIndexInventoryTests`. Les corrections de données sont des migrations versionnées (`Infrastructure/Migrations/`).

## Alternatives écartées

- **PostgreSQL** : chaque champ ajouté à une soirée aurait demandé une migration de schéma, à coordonner avec la révision précédente encore en service. Le gain, l'intégrité référentielle, se paie ici par du code et des tests (ci-dessous).
- **Un ORM au-dessus de MongoDB** : il masquerait les mises à jour ciblées et les pipelines d'agrégation dont le projet a besoin (décision [0006](0006-ecrire-les-champs-connus.md)).

## Conséquences

- L'intégrité référentielle est portée par le code. Les purges en cascade passent par un seul chemin (`EventChildData`) et `PersistedReferenceInventoryTests` refuse un champ de référence qu'aucune purge ni aucun export ne déclare.
- Les garanties d'expiration (sessions, jetons, compteurs de limitation, comptes invités) n'existent que dans des index TTL, d'où l'inventaire testé.
- La suite d'intégration tourne contre un vrai replica set, jamais contre un double en mémoire (`pnpm run test:api:mongo`).
