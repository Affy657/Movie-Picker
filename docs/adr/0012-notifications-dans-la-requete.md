# 0012 Notifications envoyées pendant la requête

- Statut : Acceptée, à revoir par le ticket « Outbox transactionnelle des notifications »
- Date : 2026-11-25, arbitrage E4 du registre de dette

## Contexte

Proposer un film, ouvrir un sondage ou supprimer une soirée prévient les participants par une notification push et une entrée dans leur boîte de réception. Le volume est de quelques notifications par soirée, pour 29 comptes au moment de l'arbitrage.

## Décision

`EventAudienceNotifier` est le seul chemin pour notifier l'audience d'une soirée. Il est appelé par le handler après l'écriture, dans la même requête : il filtre les destinataires selon leurs réglages, envoie les push, puis écrit les entrées de boîte de réception. Un destinataire en échec ne prive pas les suivants, et une erreur est journalisée sans faire échouer la requête. Les rappels de soirée, eux, partent d'une passe planifiée, dédupliquée par `push_dedup_markers`.

## Alternatives écartées

- **Une outbox** (`push_outbox` écrite dans la transaction, vidée par le planificateur) : jugée disproportionnée à ce volume le 2026-11-25, à rouvrir sur un p95 des `POST` de soirée au-dessus de 500 ms ou sur un incident Web Push.

## Conséquences

- Une instance arrêtée entre la fin de l'écriture et l'envoi perd la notification, push et boîte de réception comprises.
- La durée de la requête inclut l'envoi des push.
- Le ticket du board « Outbox transactionnelle des notifications » reprend la question pour ce qu'elle montre du traitement de la double écriture ; il remplacera cette décision par une nouvelle.
