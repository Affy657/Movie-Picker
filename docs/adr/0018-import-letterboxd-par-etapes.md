# 0018 Import Letterboxd par étapes, chacune une requête lancée par une file

- Statut : Acceptée
- Date : 2026-12-23

## Contexte

La synchronisation Letterboxd et l'import du fichier d'export travaillaient pendant la requête. Lire un profil prend plusieurs secondes par page, et chaque film se cherche dans le catalogue TMDB, dont le budget d'appels est partagé par toute l'API. Un premier import de plusieurs centaines de films dépassait donc ce qu'une requête peut tenir : la synchronisation s'arrêtait à 300 films nouveaux, et l'import du fichier découpait ses lots dans le navigateur, qui devait rester ouvert. Une coupure faisait tout recommencer.

Cloud Run coupe le processeur d'une instance hors requête et peut l'arrêter à tout moment : un travail lancé en mémoire après la réponse avance au ralenti, puis disparaît.

## Décision

Un import est un document de `letterboxd_imports`, un par compte et par sorte (synchronisation ou fichier). `LetterboxdImportStarter` l'écrit, met sa première étape dans la file et la route répond 202. `LetterboxdImportStepRunner` exécute une étape :

- il la réserve par un bail (`ClaimStepAsync`), donc deux livraisons de la même étape ne travaillent pas ensemble ;
- la première étape lit le profil et enregistre la liste des films à traiter, les suivantes avancent par lots de 20 pendant 30 secondes et enregistrent l'avancée après chaque lot ;
- il met l'étape suivante dans la file avant de répondre.

La file est Google Cloud Tasks : elle rappelle `POST /api/v1/scheduler/letterboxd-import-steps` avec un jeton OIDC, comme Cloud Scheduler. Une étape dont l'instance s'arrête est rappelée, et reprend au dernier lot enregistré dès que le bail est échu. Quand Letterboxd ou TMDB ne répond pas, l'import attend 1, 5 puis 15 minutes avant de s'avouer en échec, et garde ce qu'il a ajouté. Sans `LETTERBOXD_IMPORT_QUEUE` (poste de développement, tests), les étapes tournent dans le processus.

Le front lit l'avancée par `GET /api/v1/users/me/letterboxd-import`, toutes les deux secondes tant qu'un import avance.

## Alternatives écartées

- **Un `BackgroundService`** : il demande un processeur alloué en permanence, donc une instance payée jour et nuit pour quelques imports par jour.
- **Un job Cloud Scheduler qui vide une collection**, comme l'outbox des notifications : une étape par minute au mieux, un import de 700 films durerait un quart d'heure de plus, et la passe tournerait surtout à vide.
- **Cloud Run Jobs** : une deuxième image à déployer et une minute de démarrage, pour un travail qui tient dans des requêtes courtes.
- **Pousser l'avancée par SSE** : le palier gratuit d'Atlas n'admet que 5 change streams ([0013](0013-temps-reel-par-change-stream.md)), déjà pris par les soirées, et une avancée en pourcentage supporte deux secondes de retard.

## Conséquences

- Fermer l'onglet, perdre le réseau ou déployer l'API n'arrête plus un import.
- Une étape peut être rejouée après une coupure : chaque écriture supporte d'être faite deux fois, et un film déjà ajouté dans le lot interrompu compte alors comme déjà présent.
- La file et son compte appelant doivent exister avant le premier déploiement qui les nomme : sans eux, démarrer un import répond 503. L'`apply` de Terraform passe donc d'abord.
- `POST /letterboxd/sync` et `POST /letterboxd/export/import` restent servies au front d'avant, jusqu'à la date de l'échéancier des retraits.
