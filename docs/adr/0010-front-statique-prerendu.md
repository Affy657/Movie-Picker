# 0010 Front statique prérendu plutôt que rendu serveur

- Statut : Acceptée
- Date : 2026-09-10, prérendu des routes publiques

## Contexte

Les pages publiques (accueil, « Comment ça marche », fiches de films, profils et listes publics, /tech) doivent être indexées et s'afficher vite sur un téléphone moyen. Le reste de l'application vit derrière une session et n'a rien à indexer.

## Décision

Une application React construite par Vite en fichiers statiques. La dernière étape du build (`apps/web/scripts/prerender.mjs`) rend les routes de `PRERENDERED_ROUTES` dans un navigateur simulé, sans réseau, et en écrit le HTML avec les styles de la route en ligne. Firebase Hosting sert ces pages, et la coquille de l'application pour toutes les autres routes.

## Alternatives écartées

- **Next.js ou un autre rendu serveur** : un serveur Node de plus à exploiter, à surveiller et à payer, pour des pages dont le contenu indexable tient dans l'en-tête, le titre et l'état de chargement.
- **Aucun prérendu** : les moteurs et les aperçus de partage recevaient une coquille vide.

## Conséquences

- Une page qui interroge l'API prérend son en-tête et son `<h1>`, pas ses données : le prérendu ne touche jamais le réseau.
- Le build échoue si une page prérendue n'a pas de `<h1>`, ou si une route en `noindex` ne déclare pas qu'elle n'est prérendue que pour le premier affichage (`PRERENDERED_FOR_FIRST_PAINT_ONLY`).
- L'accueil n'est pas prérendu : son titre est peint dans la coquille de démarrage, ce qui en fait l'élément LCP (contrainte C2 du registre).
