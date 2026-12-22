# Commandes de la passe hebdomadaire

Référence de [SKILL.md](../SKILL.md). Dépôt `Affy657/Movie-Picker`, projet GCP `<PROJET_GCP>`, région `europe-west1`.

Commandes POSIX, à lancer par l'outil Bash et non PowerShell. `gh` complet demande le poste : un fil cloud passe par `gh api`.

## GitHub

```bash
gh pr list --repo Affy657/Movie-Picker --author app/dependabot --state open --json number,title,mergeable,mergeStateStatus,statusCheckRollup
gh api "repos/Affy657/Movie-Picker/dependabot/alerts?state=open"
gh api "repos/Affy657/Movie-Picker/code-scanning/alerts?state=open"
gh issue list --repo Affy657/Movie-Picker --state open --label user-feedback
gh run list --repo Affy657/Movie-Picker --branch master --limit 3
```

Workflows planifiés, dernier statut :

```bash
gh run list --repo Affy657/Movie-Picker --workflow security-scan.yml --limit 1 --json conclusion,createdAt
```

Même commande avec `backup-mongo.yml` (chaque jour) et `mutation.yml` (chaque lundi). GitHub démarre les runs planifiés de ce dépôt avec environ cinq heures de retard : ce n'est pas une panne.

Outils épinglés à la main (gitleaks, actionlint, zizmor, SonarScanner, sentry-cli, mongo tools, images MongoDB et Trivy) contre leur dernière version publiée :

```bash
pnpm run check:tools
```

La montée se fait dans les fichiers que le script cite, digest ou somme de contrôle compris, puis `pnpm run check:workflows` et `pnpm run check:secrets` rejouent les nouvelles versions.

Liaisons IAM hors de ce que `infra/terraform` décrit (projet, buckets, secrets, comptes de service, dépôt d'images, services Cloud Run), clés de compte de service, comptes non décrits encore actifs, et secrets dont la dernière version a plus d'un an :

```bash
pnpm run check:iam
```

Une liaison de trop se retire à la main (`gcloud <ressource> remove-iam-policy-binding`), jamais en la décrivant pour la faire taire ; un secret trop vieux se fait tourner dans la console du fournisseur puis `gcloud secrets versions add`.

Merge d'une PR Dependabot :

```bash
gh pr merge <n> --repo Affy657/Movie-Picker --merge
```

## Scores Lighthouse réels

Les rapports viennent du dernier `deploy.yml`, pas du dernier `master` : noter leur date. Ils sont gardés 7 jours, un artefact par runner ; au-delà, il n'y a rien à lire, ce qui ne veut pas dire que tout va bien.

```bash
RUN=$(gh run list --workflow=deploy.yml --repo Affy657/Movie-Picker --limit 1 --json databaseId --jq '.[0].databaseId')
gh run download "$RUN" --repo Affy657/Movie-Picker --pattern 'lighthouse-reports-*' --dir "${TMPDIR:-/tmp}/lh"
```

Un fichier `lighthouse-reports-<n>/report-<slug>.json` par page, deux pages par runner. Lire `categories.performance.score`, `categories.accessibility.score`, `categories["best-practices"].score`, `categories.seo.score` (valeurs de 0 à 1, les seuils de [configs/lighthouse-budgets.json](../../../../configs/lighthouse-budgets.json) sont sur 100).

Ce qui déclenche une alerte dans le rapport :

- `accessibility` ou `best-practices` en dessous de 100 : seuil sans aucune marge, le gate rougit au prochain déploiement et laisse `deploy-front` en `skipped` ;
- `performance` à moins de 3 points de son seuil (85 en général, 80 pour `watchlist`) ;
- `seo` sous 95 sur une page indexable.

## Google Cloud

Trafic par classe de code sur 7 jours :

```bash
TOKEN=$(gcloud auth print-access-token)
END=$(date -u +%Y-%m-%dT%H:%M:%SZ); START=$(date -u -d '7 days ago' +%Y-%m-%dT%H:%M:%SZ)
curl -sS -G -H "Authorization: Bearer $TOKEN" \
  "https://monitoring.googleapis.com/v3/projects/<PROJET_GCP>/timeSeries" \
  --data-urlencode 'filter=metric.type="run.googleapis.com/request_count" AND resource.labels.service_name="movie-picker-api"' \
  --data-urlencode "interval.startTime=$START" --data-urlencode "interval.endTime=$END" \
  --data-urlencode 'aggregation.alignmentPeriod=86400s' \
  --data-urlencode 'aggregation.perSeriesAligner=ALIGN_SUM' \
  --data-urlencode 'aggregation.crossSeriesReducer=REDUCE_SUM' \
  --data-urlencode 'aggregation.groupByFields=metric.labels.response_code_class'
```

Latence p95 : même requête avec `metric.type="run.googleapis.com/request_latencies"` et `aggregation.perSeriesAligner=ALIGN_PERCENTILE_95`.

`gcloud alpha` n'est pas installé sur le poste : passer par l'API REST.

Erreurs applicatives :

```bash
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="movie-picker-api" AND severity>=ERROR' \
  --project <PROJET_GCP> --freshness=7d --limit=50 --format=json
```

L'API journalise en `jsonPayload` (`Category`, `Message`, `State."{OriginalFormat}"`), jamais en `textPayload`, qui revient vide : regrouper les erreurs par `jsonPayload.State."{OriginalFormat}"`.

Révision active et image déployée :

```bash
gcloud run services describe movie-picker-api --region europe-west1 \
  --format="value(status.latestReadyRevisionName,spec.template.spec.containers[0].image)"
gcloud run services list --region europe-west1 --format="value(metadata.name)"
```

Le projet porte deux services Cloud Run, `movie-picker-api` (le bon) et `api`. Rejouer la requête de trafic ci-dessus avec `resource.labels.service_name="api"` : si elle ne renvoie aucune série, le service est mort et ne fait que coûter de l'argent et offrir de la surface d'attaque.

## MongoDB Atlas

MCP `mongodb`, outils `atlas-*` :

- `atlas-list-alerts` : alertes ouvertes sur le projet ;
- `atlas-get-performance-advisor` : index manquants et requêtes lentes, la source la plus utile de la semaine ;
- `atlas-inspect-cluster` : version, tier, occupation disque.

Le cluster dev et le cluster prod sont encore partagés (dette connue) : bien vérifier sur quelle base porte chaque résultat avant de conclure.

## Domaine et certificat

Front : `www.movie-picker.fr` (Firebase Hosting). API : `api.movie-picker.fr` (Cloud Run). `movie-picker.fr` et `web.movie-picker.fr` redirigent en `301` vers `www`, sauf `https://web.movie-picker.fr/sw.js`, qui répond `200` avec le worker qui désinstalle les anciens.

```bash
for host in www.movie-picker.fr api.movie-picker.fr; do
  echo | openssl s_client -connect "$host:443" -servername "$host" 2>/dev/null \
    | openssl x509 -noout -enddate -subject
done
curl -sS -o /dev/null -w "front %{http_code}\n" --max-time 15 https://www.movie-picker.fr/
curl -sS -o /dev/null -w "api %{http_code}\n" --max-time 15 https://api.movie-picker.fr/health
```

## SonarCloud

```bash
pnpm run check:sonar
curl -sS "https://sonarcloud.io/api/project_analyses/search?project=Affy657_Movie-Picker&branch=master&ps=1"
```

La première liste les issues, hotspots, notes et couverture de `master`, la seconde donne la date de la dernière analyse.
