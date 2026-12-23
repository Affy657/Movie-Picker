# 0017 Chiffrer les adresses e-mail avec une clé par compte

- Statut : Acceptée
- Date : 2026-12-22

## Contexte

L'adresse e-mail est en clair dans `users.email`, `users.pendingEmail` (celle qui attend sa confirmation) et `users.identities[].email`. Une archive quotidienne vit 30 jours, une archive mensuelle 400, plus 7 jours de suppression réversible du bucket : une adresse supprimée reste lisible jusqu'à 407 jours dans un fichier que personne ne peut modifier. Une archive volée livre aussi toutes les adresses.

Trois contraintes pèsent sur la solution. La connexion, l'inscription, la réinitialisation, Ko-fi et le back-office cherchent un compte par son adresse, et un index unique garantit qu'elle ne sert qu'une fois. Pendant un déploiement et après un retour arrière, la révision précédente lit et écrit la même base ([0007](0007-api-n-sert-le-front-n-1.md)). Le palier gratuit d'Atlas ne fournit aucun instantané : l'archive quotidienne est la seule copie.

## Décision

- **Une chaîne de trois clés.** Une clé Cloud KMS ouvre au démarrage une clé maîtresse de 32 octets, rangée chiffrée dans Secret Manager. La clé maîtresse emballe une clé AES-256 par compte, et celle-ci scelle les adresses du compte en AES-GCM (`PersonalDataKeys`, `AccountCipher`). L'identifiant du compte et le nom du champ entrent dans les données authentifiées : une valeur recopiée sur un autre compte ou un autre champ ne s'ouvre pas.
- **Les clés de compte à part.** Elles vivent dans la collection `account_keys`, exclue de l'archive quotidienne et copiée sous un préfixe gardé 6 jours, plus les 7 jours de suppression réversible et le passage par une ancienne version de l'objet. Supprimer un compte supprime sa clé dans la même transaction. Une clé ne tourne pas, donc les clés du jour ouvrent toute archive plus ancienne.
- **Une empreinte pour chercher.** `emailFingerprint` est un HMAC-SHA-256 de l'adresse normalisée, sous une clé dérivée de la clé maîtresse. Elle porte l'index unique et remplace l'adresse dans les filtres.
- **Une bascule en deux versions.** La première écrit le clair et le chiffré, et une migration répétable complète les comptes ; tant que le clair existe, il fait foi, parce que la révision précédente peut encore le changer seul. La seconde efface le clair, après avoir relu et comparé chaque adresse.

## Alternatives écartées

- **Le chiffrement par champ de MongoDB** : une bibliothèque native de plus dans l'image, et une clé par compte y interdit aussi la recherche par égalité, donc l'empreinte resterait à écrire.
- **Un appel à KMS par clé de compte** : une liste de comptes ferait un appel réseau par ligne, et une panne de KMS bloquerait les connexions au lieu des seuls démarrages.
- **La clé maîtresse en clair dans Secret Manager** : une lecture suffit à la copier. KMS ajoute une seconde autorisation, révocable et journalisable.
- **Le trousseau Data Protection** : il est exclu des archives, une base perdue emporterait toutes les adresses. Il expire et se renouvelle, ce qui convient à des sessions, pas à une donnée gardée des années.
- **Raccourcir la rétention mensuelle à 90 jours** : 97 jours au lieu de 407 sans une ligne de code, mais une archive volée reste lisible et une corruption découverte tard n'a plus de copie saine.

## Conséquences

- Une adresse supprimée devient illisible partout en 15 jours au plus, sauf dans les archives prises avant l'effacement du clair, qui expirent 407 jours après lui.
- Le nom affiché, le pseudo, la bio et le compte Letterboxd restent en clair dans les archives : la recherche de membres et les pages publiques les lisent.
- L'empreinte d'un compte supprimé reste dans les archives. Elle ne rend pas l'adresse, mais qui détient la clé maîtresse peut vérifier si une adresse précise y figurait.
- Perdre une clé de compte ne perd pas le compte : l'empreinte reconnaît l'adresse retapée, et une nouvelle clé la rechiffre. Perdre la clé maîtresse ou celle de KMS arrête l'API, d'où une copie de secours hors ligne, exigée avant d'effacer le clair.
- Avant l'effacement du clair, revenir à une révision qui ignore `pendingEmailSealed` peut faire réapparaître un changement d'adresse annulé entre-temps. Il reste sans effet tant que le lien reçu par e-mail n'est pas ouvert.
- Une fois le clair effacé, l'API ne revient plus à une révision antérieure à la première version.
- Une restauration ramène des comptes supprimés depuis : un compte restauré sans clé est reconnu comme supprimé et effacé de nouveau.
- Lire un compte demande une seconde lecture en base pour sa clé, évitée par un cache d'instance de courte durée.
