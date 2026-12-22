# 0004 Session par cookie plutôt que par jeton JWT

- Statut : Acceptée
- Date : 2026-04-07, sessions stockées côté serveur

## Contexte

Le front et l'API sont servis par Movie Picker lui-même, sous le même domaine parent. Un compte doit pouvoir être déconnecté partout (changement de mot de passe, « déconnecter tous les appareils », suppression du compte), et le jeton de session ne doit pas être lisible par un script injecté dans la page.

## Décision

Authentification par cookie d'ASP.NET Core avec un `ITicketStore` : le cookie `__session` ne porte qu'une clé, le ticket vit dans MongoDB (`MongoAuthTicketStore`), mis en cache 30 s par instance (`CachedAuthTicketStore`). Cookie `HttpOnly`, `Secure`, `SameSite=Lax`, expiration glissante. Le nom `__session` est imposé par Firebase Hosting, qui ne relaie que ce cookie vers Cloud Run : c'est ce qui permet de servir l'API sous l'adresse du site et d'échapper au plafond de sept jours que Safari pose sur un cookie d'un autre hôte.

## Alternatives écartées

- **JWT porté par le front** : irrévocable avant son expiration sans liste de révocation, c'est-à-dire sans revenir à un état côté serveur ; stocké en `localStorage`, il devient lisible par tout script de la page.
- **JWT dans un cookie** : garde la non-lisibilité, mais toujours pas la révocation immédiate, pour un gain nul puisqu'il n'y a qu'un seul service à authentifier.

## Conséquences

- Une révocation est effective tout de suite sur l'instance qui la traite, en quelques instants sur les autres quand leur change stream est ouvert (décision [0013](0013-temps-reel-par-change-stream.md)), et en 30 s au plus sinon (contrainte C14 du registre, déclarée hors périmètre dans `SECURITY.md`).
- Toute route qui lit la session vit sous `/api/v1`, et tout nouveau cookie lu par l'API passe par `__session` ou par une route qui reste sur l'hôte de l'API (`.claude/rules/session-and-hosting.md`).
- Le contrat OpenAPI déclare ce cookie sur chaque route authentifiée (`SessionCookieSecurityOperationFilter`).
