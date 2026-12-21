# 0007 L'API N sert le front N-1

- Statut : Acceptée
- Date : 2026-11-18, porte `check:contract-compat`

## Contexte

Le front est une application installable dont le service worker garde l'ancienne version en cache plusieurs jours. `deploy.yml` publie l'API avant le front. Pendant ce temps, des navigateurs appellent la nouvelle API avec l'ancien front.

## Décision

Une version de l'API sert aussi le front de la version précédente :

- une route, une méthode ou une propriété de réponse ne disparaît pas et ne devient pas optionnelle dans la version qui cesse de s'en servir ;
- un champ ajouté à une requête reste optionnel côté API ;
- les migrations de données ne font qu'ajouter.

`pnpm run check:contract-compat`, joué par le hook pre-push et la CI, compare le contrat OpenAPI de la dernière version publiée à l'arbre courant et échoue sur tout retrait. Un retrait voulu se déclare dans `ALLOWED_REMOVALS` avec une date, et l'échéancier des retraits (`scripts/removal-schedule.json`, `check:removal-schedule`) fait échouer la porte le jour où la chose peut et doit partir.

## Alternatives écartées

- **Versionner l'URL à chaque rupture (`/api/v2`)** : deux API à tenir pour un seul client, le front, qui rattrape la nouvelle version en quelques jours.
- **Forcer la mise à jour du front avant d'appeler l'API** : le service worker n'est pas sous contrôle au moment où l'API change.

## Conséquences

- Une route ne se renomme pas pour suivre une nouvelle convention : elle vivrait en double une version.
- Un champ gardé pour l'ancien front part 30 jours après la mise en production de la version qui cesse d'en dépendre, sans que personne ait à s'en souvenir.
