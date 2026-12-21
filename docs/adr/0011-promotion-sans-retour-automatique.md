# 0011 Promotion après sondes, retour arrière à la main

- Statut : Acceptée
- Date : 2026-09-10

## Contexte

Une mise en production doit pouvoir échouer sans qu'un utilisateur le voie, et revenir en arrière doit rester un geste sûr, répété en recette. La première chaîne de déploiement revenait en arrière toute seule après un échec des tests de fumée.

## Décision

`deploy.yml` publie une révision Cloud Run sans trafic, sous une étiquette `s-<sha7>`, joue les sondes `/health` et `/health/ready` sur l'URL étiquetée, puis déplace le trafic (`update-traffic --to-latest`) seulement si elles passent. Il ne revient jamais en arrière de lui-même. Un retour arrière est un workflow lancé à la main, `rollback.yml` pour l'API et `rollback-front.yml` pour le front, front d'abord, exercé en recette avant d'être nécessaire en production.

## Alternatives écartées

- **Retour arrière automatique**, tel qu'il existait : `update-traffic --to-revisions REV=100` épinglait le trafic, et rien ne le rebranchait, si bien que les déploiements suivants créaient des révisions à 0 % pendant que les tests de fumée, servis par l'ancienne révision, restaient verts. Il visait aussi la dernière révision prête et non celle qui sert : un second retour arrière serait reparti sur la révision déjà jugée mauvaise.
- **Déploiement canari** : sans trafic synthétique, quelques dizaines de comptes ne donnent pas de signal statistique dans une fenêtre de canari.

## Conséquences

- Une révision qui échoue à ses sondes n'a jamais servi personne.
- Une régression vue après coup demande un humain, qui lance `rollback.yml` ; le workflow refuse une révision dont l'image a quitté le dépôt et sonde la cible avant de déplacer le trafic.
- `--to-latest` désépingle aussi un service figé par un retour arrière précédent.
