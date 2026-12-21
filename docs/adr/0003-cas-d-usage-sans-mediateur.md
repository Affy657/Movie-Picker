# 0003 Cas d'usage appelés directement, sans médiateur

- Statut : Acceptée
- Date : 2026-03-18, réécriture de l'API en .NET

## Contexte

Chaque action de l'API (rejoindre une soirée, voter, lancer le tirage) est un cas d'usage de `Application/UseCases/`. Il faut un point d'entrée testable par action, et un endroit unique pour les préoccupations transverses (transaction, identité, limitation de débit).

## Décision

Un cas d'usage est une classe `XHandler` derrière une interface `IXHandler`, enregistrée dans l'injection de dépendances et appelée directement par le contrôleur (`JoinEventHandler`, `IJoinEventHandler`). Les préoccupations transverses vivent là où ASP.NET Core les place déjà : filtres et attributs (`[CurrentUserId]`, `[SharedRateLimit]`), middleware, et `IUnitOfWork` appelé explicitement par le handler qui en a besoin.

## Alternatives écartées

- **MediatR ou un médiateur maison** : une indirection de plus entre la route et le code qui s'exécute, pour des comportements de pipeline que les filtres ASP.NET Core donnent déjà. La navigation « aller à la définition » mène au handler, pas à un `Send`.
- **La logique dans les contrôleurs** : impossible à tester sans hôte HTTP et contraire à la décision [0002](0002-hexagonale-dans-un-projet.md).

## Conséquences

- Un test de handler construit le handler avec ses ports en doublures, sans conteneur ni requête HTTP.
- Une transaction se lit dans le code du handler (`_unitOfWork.ExecuteAsync`), pas dans un comportement caché.
- `ReachableErrors` peut suivre l'IL d'une action jusqu'aux erreurs métier qu'elle lève, ce qui alimente les raisons d'erreur du contrat OpenAPI : un médiateur couperait ce chemin.
