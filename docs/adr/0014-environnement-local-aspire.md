# 0014 Environnement local décrit par Aspire, sans aller jusqu'au déploiement

- Statut : Acceptée
- Date : 2026-12-21

## Contexte

Lancer le projet demandait trois gestes dans l'ordre : démarrer MongoDB en replica set par un script, écrire `MONGODB_URI` dans un `.env`, puis lancer l'API et le front. L'API exporte ses traces et ses métriques par OpenTelemetry, mais seulement vers Google Cloud : sur le poste, une requête lente ou un appel MongoDB de trop ne se voyait que dans la console.

## Décision

Un projet AppHost Aspire (`apps/api-dotnet/MoviePicker.AppHost/`, Aspire 17) décrit MongoDB, l'API et le front, avec leurs dépendances et leurs sondes. `pnpm dev:aspire` lance le tout et le tableau de bord.

- La base est l'image MongoDB des tests, au même digest, en replica set d'un membre (`WithReplicaSet`), la seule topologie où tournent les transactions et le change stream. `check:tools` signale un écart entre les deux épinglages.
- L'API ne connaît pas Aspire : elle reçoit `MONGODB_URI` et les variables standard d'OpenTelemetry. `OpenTelemetrySetup` envoie traces, métriques et journaux au collecteur que désigne `OTEL_EXPORTER_OTLP_ENDPOINT` ; sans elle, rien ne change, l'export part vers Google Cloud en production et en recette, et nulle part ailleurs.
- La CI compile l'AppHost, analyseurs compris, et ne le lance pas.

## Alternatives écartées

- **Docker Compose** : il aurait fallu une image de développement pour l'API et une pour le front, donc perdre le débogueur et le rechargement de Vite, et ajouter à part un outil pour lire les traces.
- **Aspire jusqu'au déploiement** (`aspire deploy`) : l'infrastructure est décrite en Terraform et livrée par `deploy.yml`, avec provenance signée, sondes avant promotion et retour arrière. Une seconde description de la production se contredirait avec la première.
- **Un projet `ServiceDefaults`**, que propose le modèle Aspire : il sert à partager télémétrie, résilience et sondes entre plusieurs services. Il n'y a qu'une API, qui a déjà les trois.
- **Remplacer `dev:full` et les scripts de test** : les tests veulent une base jetable sans orchestrateur, et `dev:full` reste utile pour travailler sur une base Atlas de développement.

## Conséquences

- Un clone démarre en deux commandes, sans `.env`, à la recherche de films près (clé TMDB).
- Le premier lancement télécharge la CLI Aspire, 180 Mo.
- `WithReplicaSet` et `WithoutHttpsCertificate` sont encore expérimentales chez Aspire : une montée de version peut demander de reprendre `AppHost.cs`. L'enjeu se limite au poste.
- L'image MongoDB est épinglée à deux endroits.
