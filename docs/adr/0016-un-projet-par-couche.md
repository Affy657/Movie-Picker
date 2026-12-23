# 0016 Un projet par couche, la dépendance interdite ne compile pas

- Statut : Acceptée, remplace [0002](0002-hexagonale-dans-un-projet.md)
- Date : 2026-12-22

## Contexte

Les quatre couches de l'API vivaient dans un seul projet, et leurs frontières tenaient à deux contrôles écrits à la main : une liste d'espaces de noms interdits dans `check:architecture`, avec des dizaines de types du SDK Web recopiés un par un, et `LayerDependencyTests` sur l'assembly compilé. Chaque oubli dans la liste était un trou. L'API compte plus de 1 100 fichiers C# : le coût du découpage ne ferait que monter.

## Décision

Quatre projets, chacun ne référence que celui du dessous :

- `MoviePicker.Api.Domain` : entités et règles, aucun paquet ;
- `MoviePicker.Api.Application` : cas d'usage, ports, DTO et options, sans ASP.NET Core ni MongoDB ;
- `MoviePicker.Api.Infrastructure` : MongoDB, migrations, services tiers ;
- `MoviePicker.Api` : contrôleurs, pipeline HTTP, outils MCP, démarrage.

Chaque projet enregistre ses services : `AddApplication`, `AddInfrastructure`, puis `AddMoviePicker` qui les assemble. Les espaces de noms n'ont pas changé, donc ni les catégories de journaux, ni le regroupement Sentry, ni les noms enregistrés en base.

Trois points restent vérifiés par des tests, parce que le compilateur ne les voit pas (`LayerDependencyTests`) :

- un contrôleur ne nomme ni MongoDB ni la persistance, que son projet référence pour démarrer ; `check:architecture` le refuse aussi dès le pre-push ;
- un type est compilé dans le projet que son espace de noms annonce ;
- personne n'ajoute ASP.NET Core ou MongoDB aux références des deux projets du bas.

## Alternatives écartées

- **Rester dans un seul projet** : les règles tenaient, mais au prix d'une liste à entretenir, et un lecteur du dépôt ne voyait pas les couches.
- **Déplacer couche par couche** : chaque étape aurait imposé une fusion à toutes les branches ouvertes et une mise à jour des mêmes contrôles. Un script a tout déplacé en une fois, et Git suit les renommages.
- **Un cinquième projet pour les contrôleurs** : il retirerait le premier test ci-dessus, contre un projet de plus à câbler. À reprendre si la règle est un jour enfreinte.

## Conséquences

- Le trousseau de clés reste dans `MoviePicker.Api` : la base garde le nom complet de `AesGcmXmlDecryptor`, assembly comprise, et le déplacer déconnecterait tout le monde. `DataProtectionKeyEncryptionTests` fige ce nom.
- `packages.lock.json` n'existe que pour `MoviePicker.Api` et couvre les quatre projets : changer un paquet de `Infrastructure` demande de le régénérer.
- Un contrôle qui parcourt un dossier ou une seule assembly doit nommer les quatre projets, sinon il passe sans rien regarder.
- Une branche ouverte avant le découpage se fusionne avec `git -c merge.directoryRenames=true merge`.
