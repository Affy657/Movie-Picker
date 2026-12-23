---
paths:
  - "infra/**"
  - "scripts/{terraform,check-terraform,check-iam,check-secret-mounts}.mjs"
  - ".github/workflows/{infra,deploy,backup-mongo}.yml"
---

# Infrastructure GCP

Description et gestes manuels : `infra/README.md`.

- Terraform passe par `pnpm run terraform -- <commande>`, qui fournit l'image épinglée, le bucket d'état, le projet et un jeton. `pnpm run check:terraform` est la porte, sans identifiants.
- `required_version` est un plancher `~> X.Y`, pas une version exacte : Dependabot embarque un Terraform souvent en retard, et une version exacte fait échouer ses passages. Une montée de provider demande `pnpm run terraform -- providers lock`.
- Aucun identifiant de projet ni de bucket dans un fichier `.tf`.
- L'`apply` attend un clic d'un relecteur dans l'onglet Actions (environnement `infra-apply`), après lecture des deux plans. Ne pas le laisser attendre : le signaler à l'utilisateur, l'agent ne peut pas l'approuver.
- Une alerte PromQL sur une métrique de journaux toute neuve échoue au premier `apply`, faute de données : relancer une dizaine de minutes après.

## Secrets et comptes

- Un secret ajouté à `deploy.yml` demande son `secretmanager.secretAccessor` pour le compte de la révision Cloud Run, sinon elle ne démarre pas. `check:secret-mounts` compare les deux.
- Les routes `/scheduler/*` attendent un jeton OIDC signé par le compte `movie-picker-scheduler` (`movie-picker-tasks-staging` en recette), pas un secret partagé.
- Une file Cloud Tasks nommée par `deploy.yml` doit exister avant le déploiement : l'`apply` d'abord.
- `pnpm run check:iam` relève une liaison posée à la main ou un propriétaire inattendu. La liste attendue vient de `IAM_EXPECTED_OWNERS` ou du compte `gcloud` actif.
- Une adresse qui porte un secret s'ajoute à `secret_url_markers` (module `cloud-run-api`), qui l'exclut des journaux.
