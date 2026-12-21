# 0002 Architecture hexagonale dans un seul projet, vérifiée par des tests

- Statut : Acceptée, à revoir par le ticket « API découpée en projets par couche »
- Date : 2026-11-23, règles reprises sur l'assembly compilé par NetArchTest

## Contexte

L'API porte 188 cas d'usage et une cinquantaine de ports. Les règles métier (qui est hôte, combien de participants, quand une soirée est finie) doivent rester testables sans MongoDB ni ASP.NET Core, et les adaptateurs doivent pouvoir changer sans toucher au métier.

## Décision

Quatre couches dans le seul projet `MoviePicker.Api` : `Domain/` (entités et règles, ne dépend que de `System`), `Application/` (cas d'usage et ports, ne connaît ni ASP.NET Core, ni MongoDB, ni les adaptateurs), `Infrastructure/` (adaptateurs) et `Controllers/`. Les frontières sont vérifiées deux fois :

- `LayerDependencyTests` lit l'assembly compilé avec NetArchTest, ce qui voit aussi les types apportés par les `using` implicites du SDK Web ;
- `check:architecture` (`scripts/architecture/apiLayers.mjs`) refuse les `using` interdits, alias et `global using` compris, avant même la compilation.

## Alternatives écartées

- **Un projet par couche** : c'est la forme attendue, et le compilateur ferait le travail des deux règles. Au moment de la décision, le coût du découpage (fichiers de projet, tests, Dockerfile, analyse Sonar) dépassait le gain, puisque les règles tenaient déjà la frontière. Le ticket du board « API découpée en projets par couche » reprend la question.
- **Des couches tenues par la seule relecture** : rien n'arrête alors une dépendance de trop. La duplication passe aussi plus facilement : le contrôle d'hôte était écrit dans huit handlers, dans deux ordres différents, avant d'être réuni dans `HostedEvent` le 2026-11-18.

## Conséquences

- Une dépendance interdite échoue au build des tests et au hook pre-push, pas en relecture.
- Un test témoin prouve que les règles voient bien MongoDB dans les adaptateurs : elles ne peuvent pas passer en ne voyant rien.
- Le découpage en projets reste possible sans réécriture, mais un type ne doit pas changer d'assembly s'il est nommé dans des données stockées : `AesGcmXmlDecryptor` est enregistré par son nom qualifié (`DataProtectionKeySealing.cs`).
