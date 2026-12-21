# 0009 Cloud Run et Firebase Hosting plutôt que Kubernetes

- Statut : Acceptée
- Date : 2026-09-20, front regroupé sur Firebase Hosting

## Contexte

Une personne exploite le service, pour quelques dizaines de comptes et un trafic de l'ordre de 500 requêtes par jour, avec un objectif de coût proche de zéro. Le front était servi par AWS CloudFront, l'API par Google Cloud.

## Décision

- **API** : un conteneur sur Cloud Run, publié par digest, `cpu_idle` et `startup_cpu_boost`, 5 instances au plus en production et 2 en recette. Les tâches planifiées (rappels de soirée, soirées récurrentes, rappels de note, préchauffage du catalogue, sonde de la page de statut) sont des routes `/scheduler/*` appelées par Cloud Scheduler avec un jeton OIDC, décrites en Terraform ; la minuterie en mémoire `EventReminderService` ne tourne qu'en développement.
- **Front** : des fichiers statiques sur Firebase Hosting, qui relaie aussi `/api/v1/**` vers Cloud Run.
- **Infrastructure** décrite en Terraform, un module racine par environnement, déployée depuis GitHub Actions par fédération d'identité, sans clé de compte de service.

## Alternatives écartées

- **Kubernetes (GKE)** : un cluster à tenir, des nœuds à payer en permanence, pour un service qui n'a besoin ni de sidecars maison ni de plusieurs services.
- **Cloud Storage et Cloud CDN derrière un load balancer** pour le front : la règle de transfert se facture à l'heure sans palier gratuit, environ 18 $ par mois avant le premier octet servi.
- **Garder CloudFront** : deux fournisseurs à surveiller ; la migration visait le regroupement, pas l'économie.

## Conséquences

- Aucun état fiable en mémoire d'instance : les caches locaux sont plafonnés et doublés d'un cache partagé dans MongoDB, une session révoquée vit jusqu'à 30 s sur une autre instance quand son change stream n'est pas ouvert (décisions [0004](0004-session-par-cookie.md) et [0013](0013-temps-reel-par-change-stream.md)).
- Le pool de connexions MongoDB multiplié par le nombre d'instances doit rester sous la limite du cluster (contrainte C12 du registre).
- Une instance froide démarre en quelques secondes ; le Dockerfile publie en ReadyToRun pour réduire ce temps.
