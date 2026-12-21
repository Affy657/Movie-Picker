# 0013 Temps réel et révocation de session par un change stream ouvert à la demande

- Statut : Acceptée
- Date : 2026-12-21

## Contexte

Le flux SSE d'une soirée ([0008](0008-temps-reel-par-sse.md)) relisait `writeSeq` et la présence toutes les secondes, par soirée regardée et par instance : un changement mettait jusqu'à une seconde à arriver et chaque soirée ouverte coûtait deux lectures par seconde et par instance. Une session révoquée restait valable jusqu'à 30 s sur les autres instances (décision [0004](0004-session-par-cookie.md), contrainte C14). Le cluster Atlas est un M0 gratuit, partagé par la production (jusqu'à 5 instances Cloud Run), la recette (jusqu'à 2) et le poste de développement, et il n'admet que 5 change streams ouverts pour tout le cluster. Cloud Run coupe le processeur d'une instance hors requête.

## Décision

`MongoStoreChangeFeed` (`Infrastructure/Persistence/Mongo/`) ouvre un seul change stream par instance, sur toute la base, filtré sur `events`, `event_presence` et `auth_sessions` et réduit à la clé du document. Il ne l'ouvre que tant que l'instance en a l'usage : une soirée suivie en direct (`EventLiveHub` s'abonne au port `IStoreChangeFeed`) ou un ticket de session mis en cache depuis moins de 30 s (`AuthTicketCache.MayHoldTickets`), et le referme sinon.

- `EventLiveHub` ne relit la soirée qu'à un changement de son document, la présence qu'à un changement de `event_presence` ou à la prochaine échéance d'une présence (`PresenceSnapshot.ChangesAt`), et les deux à chaque réouverture du flux et au moins une fois par minute (`LiveRefreshInterval`). Le cycle de vie de la soirée se recalcule chaque seconde depuis le document en mémoire, sans lecture.
- Une session supprimée est notée révoquée dans le cache de chaque instance (`AuthTicketCache.Revoke`), une session modifiée en sort.
- Sans flux (plafond atteint, base sans replica set, coupure), l'instance retombe sur le fonctionnement de [0008](0008-temps-reel-par-sse.md) et sur la borne de 30 s, et réessaie toutes les minutes.

## Alternatives écartées

- **Un change stream par soirée ou par collection** : le plafond du M0 tomberait dès la deuxième soirée ouverte.
- **Un flux ouvert en permanence** : une instance inactive garderait sa place, et la recette et le poste de développement en prendraient trois de plus.
- **Passer à un palier payant** : un coût mensuel fixe pour une dizaine d'utilisateurs actifs, alors que le flux à la demande tient dans le palier gratuit.
- **Un fond de panier Redis ou Pub/Sub** : écarté par [0008](0008-temps-reel-par-sse.md) pour les mêmes raisons.

## Conséquences

- Un changement arrive dès son écriture, et une soirée ouverte ne coûte plus de lecture tant que rien ne bouge.
- Une révocation tombe en quelques instants sur les instances dont le flux est ouvert, et en 30 s au plus sur les autres.
- Une instance que Cloud Run laisse inactive, processeur coupé, ne referme son flux qu'à sa requête suivante ou à son arrêt : elle peut garder une place du plafond une dizaine de minutes.
- Le comportement sans flux est celui d'avant, ce qui rend le plafond sans danger mais invisible : le journal « Change feed opened » ou « Change feed unavailable » de chaque instance dit lequel des deux tourne.
