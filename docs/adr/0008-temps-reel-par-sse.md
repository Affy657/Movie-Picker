# 0008 Temps réel par flux SSE, alimenté par un sondage de la base

- Statut : Remplacée par [0013](0013-temps-reel-par-change-stream.md)
- Date : 2026-11-16

## Contexte

La page d'une soirée sondait l'API toutes les 3,5 s : un vote mettait plusieurs secondes à apparaître chez les autres, et chaque participant coûtait des allers-retours à MongoDB. L'API tourne sur Cloud Run, jusqu'à 5 instances sans état partagé, avec un délai de requête de 300 s.

## Décision

`GET /api/v1/events/{slug}/stream` ouvre un flux d'événements envoyés par le serveur (SSE), alimenté par `EventLiveHub` : par instance, une seule tâche par soirée regardée relit `writeSeq` et la présence toutes les secondes et prévient tous les abonnés de cette instance par des `Channel` bornés. La présence (« en train de proposer un film ») passe par le même flux, avec un battement de 30 s dans `event_presence` (index TTL).

- `EventStreamGate` plafonne les flux ouverts par instance, par compte et par adresse anonyme, pour qu'un client ne prenne pas toutes les places de requête de Cloud Run. Cloud Run ne signale pas à l'API qu'un navigateur est parti : la page rechargée garde sa place jusqu'à 270 s. Au plafond d'un compte, le nouveau flux ferme donc le plus ancien du compte au lieu d'être refusé ; une adresse anonyme, que plusieurs personnes peuvent partager, reste refusée.
- Un flux se ferme après 270 s, sous le délai de Cloud Run, et le navigateur se reconnecte.
- Le front garde le sondage en repli, quand le flux manque ou se tait 25 s.

## Alternatives écartées

- **SignalR ou WebSocket** : bidirectionnel alors que le client n'a rien à pousser sur ce canal (ses actions passent par les routes REST), et il faudrait un fond de panier (Redis, service managé) pour diffuser entre instances.
- **Un fond de panier Redis ou Pub/Sub** : un service de plus à payer et à exploiter pour quelques soirées ouvertes en même temps.
- **Garder le sondage du client** : le coût MongoDB croissait avec le nombre de participants, il ne croît plus qu'avec le nombre de soirées ouvertes par instance.

## Conséquences

- Un changement met jusqu'à une seconde à arriver, et chaque soirée ouverte coûte une lecture par seconde et par instance qui la regarde. Les change streams de MongoDB supprimeraient les deux, sous réserve du nombre de flux que le palier du cluster accepte.
- `text/event-stream` est exclu de la compression, sinon les événements restent bloqués dans le tampon.
