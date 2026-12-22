# Board de la roadmap

La base de l'artefact `Tva1BX99FrYcMDtjdzkkjd` est la seule source de la roadmap : l'utilisateur y déplace les tickets sans commit. `docs/roadmap.md` en est une photo, régénérée à chaque livraison. Outils : `db_*` du serveur `claude-artifacts`, ou `ArtifactData`.

- **Ticket** : document `tickets/<id>` avec `title`, `desc`, `size` (`S`, `M`, `L`, `XL`, `?`), `theme`, `col` (`encours`, `prochainement`, `backlog`, `pause`, `rejetee`, `livre`), `rank`, `work`. `meta/board` porte `themes` et `changedAt`.
- **Lire** : `db_query` sur `tickets`, `col` égal à `prochainement`, trié par `rank`.
- **`work`** : `db_get`, puis `db_write` `update` avec `ifVersion`, ce champ seul : `{state, at, thread, threadTitle}`, `state` parmi `en-cours`, `pr` (avec `pr`, `prNumber`), `master`, `livre` (avec `version`).
- **Toute autre écriture** (colonne, rang, texte) pose aussi `changedAt` de `meta/board` à l'heure courante, dans le même `db_write`.
- La dette technique ne va pas sur le board.

## Photo, juste avant `pnpm run release`

1. `db_get` de `meta/board`. Si `changedAt` est celui que cite l'en-tête de `docs/roadmap.md`, s'arrêter là.
2. `db_query` des tickets des colonnes `encours`, `prochainement`, `backlog`, `pause`, `rejetee` (limit 200).
3. Recopier ces documents tels quels dans un fichier hors du dépôt, la meta en première ligne puis un ticket par ligne.
4. `pnpm run roadmap:snapshot -- <fichier>`.

Sans accès à la base, ne rien écrire et le dire à la fin : la livraison suivante rattrape la photo.
