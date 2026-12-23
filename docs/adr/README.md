# Décisions d'architecture

Chaque fichier raconte une décision qui structure Movie Picker : le contexte qui l'a imposée, ce qui a été choisi, les alternatives écartées et ce que le choix coûte. Une décision qui change ne se réécrit pas : un nouveau fichier la remplace, et l'ancien passe au statut « Remplacée par » avec son lien.

Les contraintes de détail (ce qui casse en silence si on y touche) restent dans [`technical-debt.md`](../technical-debt.md), sections « Contraintes », « Impasses » et « Écartées ». Ces fichiers-ci n'en gardent que le raisonnement.

| N° | Décision | Statut |
| --- | --- | --- |
| [0001](0001-mongodb.md) | MongoDB plutôt qu'une base relationnelle | Acceptée |
| [0002](0002-hexagonale-dans-un-projet.md) | Architecture hexagonale dans un seul projet, vérifiée par des tests | Remplacée par [0016](0016-un-projet-par-couche.md) |
| [0003](0003-cas-d-usage-sans-mediateur.md) | Cas d'usage appelés directement, sans médiateur | Acceptée |
| [0004](0004-session-par-cookie.md) | Session par cookie plutôt que par jeton JWT | Acceptée |
| [0005](0005-concurrence-optimiste.md) | Concurrence par versions optimistes et compteur d'écriture | Acceptée |
| [0006](0006-ecrire-les-champs-connus.md) | Écrire les champs connus plutôt que remplacer le document | Acceptée |
| [0007](0007-api-n-sert-le-front-n-1.md) | L'API N sert le front N-1 | Acceptée |
| [0008](0008-temps-reel-par-sse.md) | Temps réel par flux SSE, alimenté par un sondage de la base | Remplacée par [0013](0013-temps-reel-par-change-stream.md) |
| [0009](0009-cloud-run-et-hosting.md) | Cloud Run et Firebase Hosting plutôt que Kubernetes | Acceptée |
| [0010](0010-front-statique-prerendu.md) | Front statique prérendu plutôt que rendu serveur | Acceptée |
| [0011](0011-promotion-sans-retour-automatique.md) | Promotion après sondes, retour arrière à la main | Acceptée |
| [0012](0012-notifications-dans-la-requete.md) | Notifications envoyées pendant la requête | Acceptée |
| [0013](0013-temps-reel-par-change-stream.md) | Temps réel et révocation de session par un change stream ouvert à la demande | Acceptée |
| [0014](0014-environnement-local-aspire.md) | Environnement local décrit par Aspire, sans aller jusqu'au déploiement | Acceptée |
| [0015](0015-console-d-administration.md) | Console d'administration réservée aux passkeys, journal chaîné ancré dans Cloud Logging | Acceptée |
| [0016](0016-un-projet-par-couche.md) | Un projet par couche, la dépendance interdite ne compile pas | Acceptée |
| [0017](0017-chiffrer-les-adresses-par-compte.md) | Adresses e-mail chiffrées avec une clé par compte, retrouvées par empreinte | Acceptée |
| [0018](0018-import-letterboxd-par-etapes.md) | Import Letterboxd par étapes, chacune une requête lancée par une file | Acceptée |

## Format

```markdown
# NNNN Titre à l'infinitif ou au nominal

- Statut : Proposée, Acceptée, ou Remplacée par [NNNN](NNNN-titre.md)
- Date : AAAA-MM-JJ, celle du commit qui a mis la décision en place

## Contexte
## Décision
## Alternatives écartées
## Conséquences
```

Le contexte dit le problème avec ses chiffres, la décision dit ce qui est fait et où le lire dans le code, les conséquences disent aussi ce que le choix coûte.
