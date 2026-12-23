---
paths:
  - "apps/api-dotnet/**/*.cs"
---

# API

Un projet par couche, chacun ne référence que celui du dessous : `MoviePicker.Api` (contrôleurs, `Infrastructure/Web`, démarrage), `MoviePicker.Api.Infrastructure`, `MoviePicker.Api.Application`, `MoviePicker.Api.Domain`. Dans ces règles, `Application/…` désigne le dossier du projet `MoviePicker.Api.Application`, et de même pour les autres.

- Un service s'enregistre dans son projet : `AddApplication`, `AddInfrastructure` (avec `AddMongoPersistence` et `AddOutboundClients`), sinon `AddMoviePicker`.
- Un contrôleur ne nomme ni MongoDB ni la persistance. Seul un test l'arrête, le compilateur laisse passer.
- Changer un paquet d'un des projets demande de régénérer le verrou : `dotnet restore MoviePicker.Api/MoviePicker.Api.csproj -p:RestoreLockedMode=false --force-evaluate`.

## Identité et droits

- Sous `[Authorize]`, l'action reçoit `[CurrentUserId] string userId` et le passe au handler. `ICurrentUserAccessor` ne sert qu'aux routes où le compte est facultatif.
- Le contrôle d'hôte passe par `HostedEvent.LoadForHostAsync` (non-hôte d'abord, soirée finie ensuite) ou `LoadForHostEvenFinishedAsync`. L'hôte est un compte : le créateur et les co-hôtes. L'en-tête `X-Host-Token` et la clé `?host=` d'anciens liens sont ignorés sans erreur.
- Une route nouvelle, ou un droit qui change, passe d'abord par sa ligne dans `docs/access-matrix.md`, avec la règle voulue : `AccessMatrixTests` rejoue chaque case contre la vraie API et refuse une route sans ligne. La façon de l'écrire est en tête du tableau.
- Une route mutante anonyme se déclare dans `AnonymousMutatingEndpointsTests`.
- Un plafond posé dans un handler passe par `ISharedQuota`, sinon par `[SharedRateLimit]`, cumulable. Une fenêtre fixe laisse passer le double à la bascule : ce n'est pas une garantie exacte.
- Une écriture qui crée un document appartenant à un compte appelle `AccountPresence.RequireAccountAsync` juste avant : une session en cache ou une synchronisation en cours ne doit rien recréer après la suppression du compte.
- Sous `/api/v1/admin`, un non-administrateur reçoit 404 partout.

## Routes

- Une ressource propre à un compte vit sous `/users/me/…`, en miroir de `/users/{handle}/…`. Une ressource partagée garde sa racine (`/events/{slug}`, `/lists/{id}`). Une collection a une seule adresse, en lecture comme en écriture. Une réponse nouvelle nomme son identifiant `id`. Ne pas renommer l'existant : l'ancien front le lit.
- Toute route qui lit la session vit sous `/api/v1`, le chemin du cookie.
- Un chemin du front se construit par `Application/FrontRoutes.cs`, un message d'erreur générique par `Infrastructure/Web/GenericApiErrors.cs`.

## Contrat OpenAPI

Après un changement de DTO, de route ou de filtre : `pnpm run openapi:sync`, et committer ensemble le contrat, les types du front et `apps/web/public/openapi-v1.json`.

- Le contrat décrit le JSON réellement écrit (filtres de `Infrastructure/Web/OpenApi/`) : une propriété toujours écrite est requise, avec `| null` au besoin ; une chaîne à valeurs fermées est une énumération ; une requête ne requiert que les champs `[Required]`.
- Un tag nouveau se range dans `GROUP_TAGS` (`apps/web/src/app/pages/apiDocs/apiReference.ts`), sinon `apiReference.test.ts` échoue en CI sans que `test:changed` le voie.
- Chaque route porte un `[EndpointSummary]` en anglais. Une lecture publique à essayer dans la documentation porte `[ParameterExample]`.
- Les raisons d'erreur (`x-error-reasons`) se déduisent du code par les fabriques `Errors.<Cas>()` : une erreur levée autrement n'y figure pas.
- `check:contract-compat` refuse la disparition d'une route ou d'un champ de réponse servi par la dernière version. Un retrait voulu se déclare, daté, dans `ALLOWED_REMOVALS`.
- Un champ ajouté à une réponse casse les tests d'intégration qui vérifient la liste exacte (`FieldsOf`).

## Secrets dans les adresses et les journaux

`SensitiveQueryRedaction` (API) et `redactSensitiveUrl` (front) masquent les jetons dans les journaux, Sentry et PostHog, y compris dans un `returnTo`. Cloud Run journalise en plus l'adresse et le `Referer` bruts, que Terraform exclut par `secret_url_markers`.

Une route de l'API ou du front qui porte un secret, dans son chemin ou sa requête, s'ajoute aux trois. Ne jamais journaliser une requête brute. Une valeur venue de l'appelant passe par `LogText.SingleLine`.

CodeQL juge sur les noms : une variable qui contient `email` ou `password` et finit dans un journal est une alerte. Un identifiant de compte se journalise sans l'e-mail masqué à côté.

## Tests

- Un nouveau contrat de repository de `MoviePicker.Api.Tests` se lie aussi (`Compile Include`) dans `MoviePicker.Api.IntegrationTests.csproj`.
- Les adaptateurs en mémoire de `MoviePicker.Api.TestSupport` sont des doublures de test. L'intégration tourne sur une vraie MongoDB : `pnpm run test:api:mongo`.
- Les règles pures du domaine ont des tests de propriétés (CsCheck, `*PropertyTests.cs`) ; un échec se rejoue avec la graine dans `CsCheck_Seed`.
- Le SDK .NET de la CI peut être plus récent que celui du poste : un analyseur peut n'échouer que là-bas (CA2026 : `JsonElement.Parse`, pas `JsonDocument.Parse(...).RootElement`).
