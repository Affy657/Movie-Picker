---
paths:
  - ".github/**"
  - "scripts/{release,publish-*,rollback-*,build-headers,check-workflows,check-tool-versions,check-audit,check-secrets,scan-dast,mongo-replica-set,docker-gate,served-web-files,api-changelog,verify-local}.{mjs,cjs}"
  - "apps/api-dotnet/**/Dockerfile"
---

# CI, versions et déploiement

## CI

- Sur `master`, toutes les lanes tournent, même pour un commit de documentation : `deploy.yml` ne lit que la conclusion du run, et un run vert sans avoir rien joué autoriserait un déploiement non validé. Le filtre par chemin ne vaut que pour les PR.
- Une porte partagée par la CI et le poste s'appelle par le même `pnpm run` des deux côtés.
- Condition `head.repo.fork != true` sur chaque job d'entrée : un job sans `needs: changes` ne l'hérite pas.
- Les étapes partagées par déploiement et retour arrière sont des actions composites de `.github/actions/` : les modifier là.
- `check:workflows` passe actionlint et zizmor par Docker : actionlint sans shellcheck saute en silence la moitié de ses contrôles.

## Version

`pnpm run release` rejoue d'abord le build .NET et le lint web si leurs sources ont changé (`node scripts/release.mjs preflight` pour cette partie seule), puis réécrit `APP_VERSION`, le CHANGELOG, les chiffres du README et le journal de l'API : tout se committe ensemble. Les règles C# à exécution symbolique de SonarCloud ne se voient qu'en CI.

`publish-release` crée à la production les releases de toutes les versions arrivées depuis la dernière, chacune sur son commit quand GitHub l'accepte. Un tag annulé par un `git revert` n'est pas réutilisé.

## Déploiement

- Une cible partielle (`front` ou `api`) est refusée si l'autre lane a changé : prendre `target=all`.
- La production se lance sur la tête de `master`. Si `master` a bougé pendant la recette, relancer la recette sur la nouvelle tête.
- `web-legacy.yml` (ancienne origine) se lance à la main après un changement de `infra/web-legacy/`.
- `rollback.yml` prend `release=<sha>` ou `revision=<nom>`, sinon la révision précédente. Il refuse une release dont `apps/api-dotnet/` a changé avant celle du front servi, d'où le front d'abord ; `force=true` passe outre. `rollback-front.yml` recule d'une version à chaque lancement, ou prend `commit=<sha>`.

## Identités et chaîne d'approvisionnement

Chaque workflow qui parle à GCP tourne dans l'environnement GitHub dont il prend le compte : `production`, `staging`, `backup`, `infra-apply`, `infra-plan`.

- **Jamais `id-token: write` sur un job qui exécute du code du lockfile**, ni un environnement de déploiement à un job qui n'en a pas besoin. C'est pourquoi `build-front` et `attest-web` sont séparés.
- Le job `image` a cette permission : il construit dans BuildKit, **sans le cache GitHub Actions** (`cache-from`, `cache-to`, cache Trivy), que partagent les jobs qui exécutent le lockfile. Trivy y vient de l'action `install-trivy`, en `skip-setup-trivy: true` et `cache: false`.
- L'image et le build du front sont attestés, et la production refuse une provenance qui ne vient pas de `deploy.yml` sur `master` pour ce commit. Le sujet d'une attestation ne porte pas le chemin du registre, et le SBOM se prend avant l'étiquette : le journal Sigstore est public et ce chemin contient l'identifiant du projet.
- Le SBOM du front ne liste que les `dependencies` : un paquet importé par le bundle ou le service worker n'est jamais une `devDependency`.
- `scorecard.yml` n'admet ni `env`, ni `defaults`, ni permission d'écriture globale, ni étape hors de sa liste.

## Outils épinglés

Dependabot ne suit pas pnpm, gitleaks, actionlint, zizmor, SonarScanner, sentry-cli, les outils et l'image Mongo, ZAP ni Trivy : `pnpm run check:tools` compare chaque épinglage à la version publiée. Une image de porte est épinglée par digest une seule fois, dans le script qui la lance.

## Scans

- **Gitleaks** lit l'arbre de travail. `curl -u "$TOKEN:"` déclenche même avec un nom de variable : écrire `curl -H "Authorization: Bearer $TOKEN"`. Le mot `sentry` suivi de près par 64 hexadécimaux aussi, d'où le nom long de la somme de contrôle dans `deploy.yml`.
- **CodeQL** : une alerte se corrige dans le code. La configuration par défaut du code scanning reste éteinte, sinon GitHub refuse les résultats du workflow.
- **ZAP** parcourt la recette sans attaquer ; une alerte admise se classe avec sa raison dans `scripts/dast-rules.tsv`. Pas d'import OpenAPI ni de scan actif : il appellerait chaque route qui écrit.
