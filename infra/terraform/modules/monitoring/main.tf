locals {
  api_filter           = "resource.type = \"cloud_run_revision\" AND resource.label.service_name = \"${var.api_service_name}\""
  api_requests         = "${local.api_filter} AND metric.type = \"run.googleapis.com/request_count\""
  api_5xx              = "${local.api_requests} AND metric.label.response_code_class = \"5xx\""
  api_instances        = "${local.api_filter} AND metric.type = \"run.googleapis.com/container/instance_count\""
  uptime_passed        = "resource.type = \"uptime_url\" AND metric.type = \"monitoring.googleapis.com/uptime_check/check_passed\""
  api_health_passed    = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.api_health.uptime_check_id}\""
  api_ready_passed     = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.api_readiness.uptime_check_id}\""
  web_passed           = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.web.uptime_check_id}\""
  staging_passed       = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.staging_api_health.uptime_check_id}\""
  search_passed        = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.journey_search.uptime_check_id}\""
  showcase_passed      = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.journey_showcase.uptime_check_id}\""
  movie_page_passed    = "${local.uptime_passed} AND metric.label.check_id = \"${google_monitoring_uptime_check_config.journey_movie_page.uptime_check_id}\""
  journey_movie        = { query = "Inception", tmdb_id = 27205, page = "/film/27205-inception" }
  channels             = concat([google_monitoring_notification_channel.email.name], google_monitoring_notification_channel.sms[*].name)
  user_latency_metric  = "api_user_request_latencies"
  user_latency_promql  = "logging_googleapis_com:user_${local.user_latency_metric}"
  latency_quantile     = 0.75
  latency_threshold_ms = 500
  latency_min_requests = 50
  user_request_log_filter = join(" AND ", [
    "log_id(\"run.googleapis.com/requests\")",
    "resource.type=\"cloud_run_revision\"",
    "resource.labels.service_name=\"${var.api_service_name}\"",
    "NOT httpRequest.requestUrl=~\"/events/[^/?]+/stream([?]|$)\"",
    "NOT httpRequest.requestUrl=~\"^https?://[^/]+/health([/?]|$)\"",
    "NOT httpRequest.requestUrl=~\"^https?://[^/]+/api/v1/(scheduler|letterboxd)/\"",
  ])
  backup_published = "storage_googleapis_com:api_request_count{monitored_resource=\"gcs_bucket\", bucket_name=\"${var.backup_bucket}\", method=\"MoveObject\", response_code=\"OK\"}"
}

resource "google_monitoring_notification_channel" "email" {
  project      = var.project_id
  type         = "email"
  display_name = "Alertes Movie Picker (e-mail)"
  description  = "Canal de signalement des alertes de supervision Movie Picker"

  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_notification_channel" "sms" {
  count = var.alert_sms_number == "" ? 0 : 1

  project      = var.project_id
  type         = "sms"
  display_name = "Alertes Movie Picker (SMS)"
  description  = "Second canal des alertes de supervision Movie Picker, pour ne pas dependre de la lecture d'une boite mail"

  labels = {
    number = var.alert_sms_number
  }
}

resource "google_monitoring_uptime_check_config" "api_health" {
  project          = var.project_id
  display_name     = "API - disponibilite (/health)"
  period           = "60s"
  timeout          = "10s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.api_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = "/health"
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "\"ok\""
    matcher = "MATCHES_JSON_PATH"

    json_path_matcher {
      json_path    = "$.status"
      json_matcher = "EXACT_MATCH"
    }
  }
}

resource "google_monitoring_uptime_check_config" "api_readiness" {
  project          = var.project_id
  display_name     = "API - readiness (/health/ready, MongoDB)"
  period           = "900s"
  timeout          = "15s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.api_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = "/health/ready"
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "\"ok\""
    matcher = "MATCHES_JSON_PATH"

    json_path_matcher {
      json_path    = "$.dependencies[0].status"
      json_matcher = "EXACT_MATCH"
    }
  }
}

resource "google_monitoring_uptime_check_config" "web" {
  project          = var.project_id
  display_name     = "Front - disponibilite (${var.web_host})"
  period           = "300s"
  timeout          = "10s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.web_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = "/"
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }
}

resource "google_monitoring_uptime_check_config" "staging_api_health" {
  project          = var.project_id
  display_name     = "Recette API - disponibilite (/health)"
  period           = "300s"
  timeout          = "10s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.staging_api_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = "/health"
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }
}

resource "google_monitoring_uptime_check_config" "journey_search" {
  project          = var.project_id
  display_name     = "Parcours - recherche de film (API puis TMDB)"
  period           = "900s"
  timeout          = "15s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.api_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = "/api/v1/movies/search?q=${local.journey_movie.query}"
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "\"id\":${local.journey_movie.tmdb_id},\"mediaType\":\"movie\""
    matcher = "CONTAINS_STRING"
  }
}

resource "google_monitoring_uptime_check_config" "journey_showcase" {
  project          = var.project_id
  display_name     = "Parcours - catalogue de l'accueil (tendances)"
  period           = "900s"
  timeout          = "15s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.api_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = "/api/v1/movies/showcase?section=trending"
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "\"movie\""
    matcher = "MATCHES_JSON_PATH"

    json_path_matcher {
      json_path    = "$.items[0].mediaType"
      json_matcher = "EXACT_MATCH"
    }
  }
}

resource "google_monitoring_uptime_check_config" "journey_movie_page" {
  project          = var.project_id
  display_name     = "Parcours - page de film partagee (${var.web_host}, Hosting puis Cloud Run)"
  period           = "900s"
  timeout          = "15s"
  selected_regions = var.regions

  monitored_resource {
    type = "uptime_url"
    labels = {
      host       = var.web_host
      project_id = var.project_id
    }
  }

  http_check {
    path           = local.journey_movie.page
    port           = 443
    request_method = "GET"
    use_ssl        = true
    validate_ssl   = true

    accepted_response_status_codes {
      status_class = "STATUS_CLASS_2XX"
    }
  }

  content_matchers {
    content = "content=\"video.movie\""
    matcher = "CONTAINS_STRING"
  }
}

resource "google_monitoring_alert_policy" "api_down" {
  project               = var.project_id
  display_name          = "API indisponible (sonde /health)"
  combiner              = "OR"
  severity              = "CRITICAL"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"
  }

  conditions {
    display_name = "Sonde /health en échec sur au moins 2 points de contrôle"

    condition_threshold {
      filter          = local.api_health_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "60s"

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Sonde** : uptime check `API - disponibilite (/health)`, toutes les 60 s depuis l'Europe, les USA et l'Asie-Pacifique.

      **Déclenchement** : au moins 2 points de contrôle en échec sur une fenêtre de 5 minutes (un seul checker en échec est ignoré pour éviter les faux positifs réseau).

      **Conduite à tenir** :
      1. Vérifier `https://${var.api_host}/health` et `https://${var.api_host}/health/ready`.
      2. Consulter les logs Cloud Run du service `${var.api_service_name}` (révision active).
      3. Vérifier Sentry (projet `${var.api_service_name}`) pour une exception de démarrage.
      4. Si l'incident suit un déploiement, déclencher le workflow `rollback.yml`.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "database_down" {
  project               = var.project_id
  display_name          = "Base de donnees injoignable (readiness API)"
  combiner              = "OR"
  severity              = "CRITICAL"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"
  }

  conditions {
    display_name = "Readiness en echec sur au moins 2 points de controle"

    condition_threshold {
      filter          = local.api_ready_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "60s"

      aggregations {
        alignment_period     = "1800s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Sonde** : uptime check `API - readiness (/health/ready)`, toutes les 15 minutes. L'endpoint exécute un ping MongoDB (délai maximal 3 s) et renvoie 503 si la base est injoignable.

      **Déclenchement** : au moins 2 points de contrôle en échec sur 30 minutes.

      **Conduite à tenir** :
      1. Vérifier l'état du cluster MongoDB Atlas (disponibilité, quota, liste d'IP autorisées).
      2. Vérifier le secret MONGODB_URI dans Secret Manager et la révision Cloud Run active.
      3. L'API répond encore sur /health : le service est vivant mais ne peut servir aucune donnée, l'impact utilisateur est total.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "web_down" {
  project               = var.project_id
  display_name          = "Front indisponible (${var.web_host})"
  combiner              = "OR"
  severity              = "CRITICAL"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"
  }

  conditions {
    display_name = "Sonde front en échec sur au moins 2 points de contrôle"

    condition_threshold {
      filter          = local.web_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "60s"

      aggregations {
        alignment_period     = "600s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Sonde** : uptime check `Front - disponibilite (${var.web_host})`, toutes les 5 minutes, vérifie un code 2xx sur la page servie par Firebase Hosting. Une redirection (301) compte comme un échec : la sonde vise le domaine canonique, pas un alias.

      **Déclenchement** : au moins 2 points de contrôle en échec sur une fenêtre de 10 minutes.

      **Conduite à tenir** :
      1. Vérifier le site Hosting sur son adresse `web.app`, puis le domaine et son certificat (`pnpm run terraform -- output web_dns`).
      2. Vérifier le dernier déploiement front (`deploy-front` dans `deploy.yml`) ; `rollback-front.yml` remet la version précédente en service.
      3. Vérifier les enregistrements DNS du domaine chez OVH.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "api_5xx" {
  project               = var.project_id
  display_name          = "API - erreurs serveur (5xx) anormales"
  combiner              = "OR"
  severity              = "ERROR"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"
  }

  conditions {
    display_name = "Plus de 20 % de reponses 5xx pendant 10 minutes"

    condition_threshold {
      filter             = local.api_5xx
      denominator_filter = local.api_requests
      comparison         = "COMPARISON_GT"
      threshold_value    = 0.2
      duration           = "600s"

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
        group_by_fields      = ["resource.label.service_name"]
      }

      denominator_aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_RATE"
        cross_series_reducer = "REDUCE_SUM"
        group_by_fields      = ["resource.label.service_name"]
      }

      trigger {
        count = 1
      }
    }
  }

  conditions {
    display_name = "Plus de 2 reponses 5xx sur 30 minutes"

    condition_threshold {
      filter          = local.api_5xx
      comparison      = "COMPARISON_GT"
      threshold_value = 2
      duration        = "0s"

      aggregations {
        alignment_period     = "1800s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
        group_by_fields      = ["resource.label.service_name"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : réponses 5xx du service Cloud Run `${var.api_service_name}`, en part du trafic et en volume absolu.

      **Seuils** : deux conditions complémentaires, combinées en OU.

      1. *Part du trafic* : plus de 20 % des requêtes en 5xx, pendant 10 minutes consécutives. Ce déclencheur est indépendant du volume, ce qui est indispensable ici : le service reçoit environ 15 000 requêtes utilisateur par mois, soit moins de 2 par fenêtre de 5 minutes, de sorte qu'un seuil exprimé en nombre absolu d'erreurs ne serait jamais franchi par une panne totale. La durée de 10 minutes évite qu'une erreur isolée, qui représente mécaniquement une part élevée d'un trafic aussi faible, ne déclenche l'alerte.
      2. *Volume absolu* : plus de 2 réponses 5xx sur 30 minutes. Ce déclencheur capte la dégradation lente que la part du trafic peut manquer lorsque le volume remonte. Référence mesurée sur 30 jours : 4 réponses 5xx pour 15 161 requêtes, soit 0,026 %, ce qui place le seuil très au-dessus du bruit constaté.

      **Conduite à tenir** :
      1. Ouvrir Sentry (projet `${var.api_service_name}`) : l'exception est regroupée en issue avec sa release (SHA du commit déployé).
      2. Vérifier `https://${var.api_host}/health/ready` : une base injoignable produit des 5xx en rafale.
      3. Consigner l'anomalie en issue GitHub via le gabarit `bug_report.yml`, puis corriger via le pipeline CI/CD.
    EOT
    )
  }
}

resource "google_logging_metric" "api_user_latencies" {
  project         = var.project_id
  name            = local.user_latency_metric
  description     = "Latency of the requests Cloud Run logs for ${var.api_service_name}, without the live event streams, held open for minutes by design, the /health probes, which reach neither MongoDB nor TMDB, and the scheduler passes and Letterboxd imports, long by nature: the latency users wait on."
  filter          = local.user_request_log_filter
  value_extractor = "REGEXP_EXTRACT(httpRequest.latency, \"([0-9.]+)s\")"

  metric_descriptor {
    metric_kind  = "DELTA"
    value_type   = "DISTRIBUTION"
    unit         = "s"
    display_name = "API - latence des requêtes utilisateur"
  }

  bucket_options {
    explicit_buckets {
      bounds = [0.025, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.5, 2, 3, 5, 10, 30, 60]
    }
  }
}

resource "google_monitoring_alert_policy" "api_latency" {
  project               = var.project_id
  display_name          = "API - latence dégradée (p75 des requêtes utilisateur)"
  combiner              = "OR"
  severity              = "WARNING"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"
  }

  conditions {
    display_name = "p75 des requêtes utilisateur supérieur à ${local.latency_threshold_ms} ms sur 10 minutes, avec au moins ${local.latency_min_requests} requêtes, pendant 5 minutes"

    condition_prometheus_query_language {
      query               = "histogram_quantile(${local.latency_quantile}, sum by (le) (increase(${local.user_latency_promql}_bucket{monitored_resource=\"cloud_run_revision\"}[10m]))) > ${local.latency_threshold_ms / 1000} and on () sum(increase(${local.user_latency_promql}_count{monitored_resource=\"cloud_run_revision\"}[10m])) >= ${local.latency_min_requests}"
      duration            = "300s"
      evaluation_interval = "60s"
      alert_rule          = "ApiUserLatencyP75"
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : 75e centile de la latence des requêtes utilisateur du service Cloud Run `${var.api_service_name}`, lu dans la métrique de journaux `${local.user_latency_metric}`. Elle reprend les requêtes que Cloud Run journalise, sans les flux temps réel des soirées (`/events/{slug}/stream`, tenus ouverts jusqu'à 270 s par conception, que Cloud Run compte comme des requêtes de cette durée), sans les sondes `/health` (environ 7 par minute, qui ne touchent ni MongoDB ni TMDB), et sans les passes planifiées et les imports Letterboxd (`/api/v1/scheduler/*`, `/api/v1/letterboxd/*`, longs par nature). La métrique native `run.googleapis.com/request_latencies` ne sait pas faire ce tri : son label `route` est vide pour ce service.

      **Déclenchement** : p75 au-dessus de ${local.latency_threshold_ms} ms sur une fenêtre glissante de 10 minutes qui compte au moins ${local.latency_min_requests} requêtes, tenu 5 minutes. Une dégradation réelle (MongoDB, TMDB, instance saturée) ralentit la majorité des requêtes et fait monter le p75 ; quelques appels lents en rafale (catalogue de l'accueil à 2 ou 3 s quand TMDB est froid, avertissements de contenu à 4,5 s chez DoesTheDogDie) ne font monter que le p95. Le plancher de ${local.latency_min_requests} requêtes écarte les heures creuses, où une seule requête fait le centile ; la sonde Sentry (`/`, une par minute) et les sondes de parcours y comptent pour une dizaine.

      **Calibrage** : rejoué sur les journaux du 2026-11-07 au 2026-12-07 (110 815 requêtes gardées, p50 = 5 ms, p95 = 150 ms environ), cette règle donne un seul épisode, le 2026-11-17 de 17:22 à 17:40 UTC (843 requêtes, p75 = 1,1 s, 189 affiches TMDB lentes). L'ancienne règle (p95 natif par code de réponse, moyenné, au-dessus de 800 ms) s'est déclenchée le 2026-12-07 à 19:28 UTC à 4 417 ms sans dégradation : p50 = 24 ms et p75 = 71 ms sur la même fenêtre, le p95 venant de flux temps réel clos et d'une trentaine d'appels TMDB et DoesTheDogDie de 1 à 5 s. Un p95 au-dessus de 1,5 s, même avec 30 requêtes au moins, aurait donné 16 à 17 épisodes sur la période.

      **Conduite à tenir** :
      1. Vérifier la latence côté MongoDB Atlas (requêtes lentes, index manquant).
      2. Vérifier le nombre d'instances Cloud Run et le plafond `max_instance_count` du module `cloud-run-api` (5 en production).
      3. Vérifier la latence de l'API TMDB, appelée par la recherche, le catalogue et les affiches.
      4. Lire les requêtes lentes dans les journaux `run.googleapis.com/requests` du service, triés par `httpRequest.latency` : un chemin qui revient désigne la route en cause.
    EOT
    )
  }

  depends_on = [google_logging_metric.api_user_latencies]
}

resource "google_monitoring_alert_policy" "new_user" {
  project               = var.project_id
  display_name          = "Nouveau compte utilisateur"
  combiner              = "OR"
  severity              = "WARNING"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"

    notification_rate_limit {
      period = "300s"
    }
  }

  conditions {
    display_name = "Création de compte journalisée par l'API"

    condition_matched_log {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${var.api_service_name}\" AND (jsonPayload.State.\"{OriginalFormat}\"=\"User registered: {UserId}\" OR jsonPayload.State.\"{OriginalFormat}\"=\"OAuth login: created account via {Provider} (userId={UserId})\")"

      label_extractors = {
        handler = "EXTRACT(jsonPayload.Category)"
        user_id = "EXTRACT(jsonPayload.State.UserId)"
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : une ligne de journal structuré (`jsonPayload.State.{OriginalFormat}`) du service Cloud Run `${var.api_service_name}` signalant la création d'un compte, par mot de passe (`User registered: {UserId}`, `RegisterUserHandler`) ou par OAuth (`OAuth login: created account via {Provider} (userId={UserId})`, `OAuthLoginHandler`).

      **Déclencheur** : chaque ligne correspondante, avec au plus une notification toutes les 5 minutes (plusieurs inscriptions rapprochées donnent un seul e-mail) et fermeture automatique après 30 minutes. Ce n'est pas une alerte d'incident mais une notification d'activité : rien à corriger.

      **Contenu** : l'identifiant Mongo du compte et l'heure. Les journaux ne portent ni e-mail ni pseudo (zéro PII), le profil se lit dans la collection `users` du cluster Atlas.

      **Conduite à tenir** : aucune. Si l'e-mail devient trop fréquent, passer la période de `notificationRateLimit` à une heure ou remplacer cette politique par un résumé quotidien.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "backup_stale" {
  project               = var.project_id
  display_name          = "Sauvegarde MongoDB en retard"
  combiner              = "OR"
  severity              = "ERROR"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "86400s"
  }

  conditions {
    display_name = "Aucune archive publiee dans le bucket de sauvegarde depuis 36 heures"

    condition_prometheus_query_language {
      query               = "max_over_time((sum(count_over_time(${local.backup_published}[36h])) or vector(0))[1h:5m]) == 0"
      duration            = "0s"
      evaluation_interval = "300s"
      alert_rule          = "MongoBackupStale"
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : requêtes `MoveObject` réussies sur le bucket de sauvegarde (`storage.googleapis.com/api/request_count`), la dernière étape de `backup-mongo.yml`, qui déplace l'archive de `pending/` vers `mongodb/` une fois sa restauration vérifiée. Une archive écrite puis refusée à la vérification ne produit pas ce mouvement.

      **Déclenchement** : aucun mouvement depuis 36 heures, évalué toutes les 5 minutes. La requête PromQL compte les points `MoveObject` des 36 dernières heures (`count_over_time`, ramené à 0 par `or vector(0)` quand la série n'a aucun point) et ne notifie que si ce compte est resté à 0 sur chaque évaluation de la dernière heure (sous-requête `[1h:5m]`, `max_over_time ... == 0`). La sauvegarde part tous les jours vers 07:30 à 08:05 UTC (cron GitHub à 02:31, retardé d'environ cinq heures par la plateforme) : 36 heures laissent passer ce retard et une journée de dérive, pas deux. L'heure de confirmation existe parce que l'évaluateur a vu la série absente pendant une seule évaluation le 2026-09-21 à 08:11 UTC, à l'instant où le point de la sauvegarde du jour arrivait, alors que la même requête rejouée sur cette fenêtre n'est jamais absente : une absence d'une évaluation est un artefact d'ingestion, pas une sauvegarde manquée. Elle est écrite dans la requête parce que l'API refuse une fenêtre de retest (`duration`) sur un PromQL dont la portée dépasse 25 heures.

      **Pourquoi une alerte ici** : l'échec d'un run planifié n'est signalé que par un e-mail de GitHub, et un run qui ne part plus ne l'est par rien : GitHub désactive les workflows planifiés d'un dépôt public sans activité pendant 60 jours, et une identité fédérée révoquée ou un bucket renommé arrêtent la sauvegarde sans rougir nulle part.

      **Conduite à tenir** :
      1. Ouvrir les runs de `backup-mongo.yml` (onglet Actions) : run rouge, run absent, ou workflow désactivé (« This scheduled workflow is disabled »).
      2. Relancer à la main : `gh workflow run backup-mongo.yml --ref master`, puis vérifier l'archive du jour avec `gcloud storage ls -l gs://<BUCKET_SAUVEGARDE>/mongodb/`.
      3. Si `gcloud storage mv` cesse d'apparaître comme `MoveObject` (changement de gcloud), adapter le filtre de cette politique dans `infra/terraform/modules/monitoring/main.tf` plutôt que de la désactiver.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "scheduler_failure" {
  project               = var.project_id
  display_name          = "Passe planifiee en echec (Cloud Scheduler)"
  combiner              = "OR"
  severity              = "ERROR"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"

    notification_rate_limit {
      period = "1800s"
    }
  }

  conditions {
    display_name = "Tentative d'un job Cloud Scheduler terminee en erreur"

    condition_matched_log {
      filter = "resource.type=\"cloud_scheduler_job\" AND severity>=ERROR AND resource.labels.job_id!=\"movie-picker-warm-catalog\" AND resource.labels.job_id!=\"movie-picker-service-status\" AND resource.labels.job_id!=\"movie-picker-notification-outbox\""

      label_extractors = {
        job    = "EXTRACT(resource.labels.job_id)"
        status = "EXTRACT(jsonPayload.status)"
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : une ligne de journal de Cloud Scheduler (`resource.type = cloud_scheduler_job`) en sévérité `ERROR`, écrite quand une tentative d'un job se termine sur autre chose qu'un 2xx : la cible a répondu 401, 503 ou pas du tout avant le délai de 300 s. Une passe qui a tourné mais laissé des éléments en échec (rappel non remis, occurrence non créée, watchlist non nettoyée) répond aussi 503, avec ses compteurs dans le corps, pour que le job la rejoue. Le rechargement du catalogue (`movie-picker-warm-catalog`, toutes les 5 heures) est exclu : son échec tient à TMDB, sans geste possible, et la home garde son instantané précédent ; la sonde de la page de statut (`movie-picker-service-status`, toutes les 5 minutes) aussi : elle n'échoue que si l'API ne répond pas, ce que les sondes de disponibilité signalent déjà, et chaque mise en ligne la ferait sonner ; l'envoi des notifications restées dans l'outbox (`movie-picker-notification-outbox`, toutes les minutes) pour la même raison : une notification abandonnée après six tentatives ou 24 heures part dans Sentry (`NotificationOutboxPass`). Un défaut d'authentification se verrait sur les trois autres jobs, qui partagent le même jeton.

      **Pourquoi une alerte dédiée** : les trois passes planifiées (`movie-picker-event-reminders` toutes les 30 minutes, `movie-picker-recurring-events` et `movie-picker-finished-events` chaque nuit) appellent les routes `/api/v1/scheduler/*` de l'API. Un échec toutes les 30 minutes reste sous les seuils de l'alerte 5xx (plus de 2 réponses 5xx sur 30 minutes, ou plus de 20 % du trafic, que les sondes gonflent) : sans cette politique, les rappels de soirée cesseraient en silence, ce qui est déjà arrivé une fois avec un jeton absent.

      **Déclencheur** : chaque ligne correspondante, avec au plus une notification toutes les 30 minutes et fermeture automatique après 30 minutes.

      **Conduite à tenir** :
      1. Lire le `status` porté par la notification : `UNAUTHENTICATED` ou `PERMISSION_DENIED` (401) signifie que l'API refuse le jeton OIDC du job (audience, compte de service `movie-picker-scheduler@` ou variables `SCHEDULER_OIDC_*` de la révision) ; `UNAVAILABLE` (503) que la révision active n'a pas la configuration OIDC, ou que la passe a laissé des éléments en échec (journal `jsonPayload` de l'API au même instant : `Failed to` suivi de l'élément) ; `DEADLINE_EXCEEDED` que la passe dépasse 300 s.
      2. Vérifier la révision active du service `${var.api_service_name}` et ses variables `SCHEDULER_OIDC_AUDIENCE` et `SCHEDULER_OIDC_SERVICE_ACCOUNT`, posées par `deploy.yml`.
      3. Relancer la passe à la main (`gcloud scheduler jobs run <job> --location europe-west1`) une fois la cause corrigée : une passe manquée n'est pas rejouée d'elle-même.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "staging_down" {
  project               = var.project_id
  display_name          = "Recette indisponible (${var.staging_api_host})"
  combiner              = "OR"
  severity              = "WARNING"
  notification_channels = [google_monitoring_notification_channel.email.name]

  alert_strategy {
    auto_close = "3600s"
  }

  conditions {
    display_name = "Sonde /health de la recette en échec sur au moins 2 points de contrôle pendant 15 minutes"

    condition_threshold {
      filter          = local.staging_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "900s"

      aggregations {
        alignment_period     = "600s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Sonde** : uptime check `Recette API - disponibilite (/health)`, toutes les 5 minutes, sur l'API de recette.

      **Pourquoi** : chaque mise en production passe d'abord par la recette (`deploy.yml`, étape `staging`), et la production refuse de partir tant que la recette ne sert pas le commit à livrer. Une recette tombée bloque donc la prochaine livraison ; mieux vaut l'apprendre avant de la lancer. Aucun utilisateur n'y accède : l'alerte part par e-mail seulement, en sévérité `WARNING`.

      **Déclenchement** : au moins 2 points de contrôle en échec pendant 15 minutes.

      **Conduite à tenir** :
      1. Vérifier `https://${var.staging_api_host}/health` et les journaux Cloud Run du service de recette.
      2. Relancer `deploy.yml` avec l'étape `staging` : la recette se remet en état en redéployant, il n'y a pas de retour arrière dédié.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "journey_down" {
  project               = var.project_id
  display_name          = "Parcours public en echec (recherche, catalogue, page de film)"
  combiner              = "OR"
  severity              = "ERROR"
  notification_channels = local.channels

  alert_strategy {
    auto_close = "3600s"
  }

  conditions {
    display_name = "Recherche de film en echec sur au moins 2 points de controle"

    condition_threshold {
      filter          = local.search_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "60s"

      aggregations {
        alignment_period     = "1800s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  conditions {
    display_name = "Catalogue de l'accueil en echec sur au moins 2 points de controle"

    condition_threshold {
      filter          = local.showcase_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "60s"

      aggregations {
        alignment_period     = "1800s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  conditions {
    display_name = "Page de film partagee en echec sur au moins 2 points de controle"

    condition_threshold {
      filter          = local.movie_page_passed
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "60s"

      aggregations {
        alignment_period     = "1800s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Sondes** : trois uptime checks en lecture seule, toutes les 15 minutes depuis l'Europe, les USA et l'Asie-Pacifique, chacune avec un contrôle du contenu et non du seul code HTTP. Aucun compte de test : rien n'est écrit en production.

      1. `Parcours - recherche de film` : `GET https://${var.api_host}/api/v1/movies/search?q=${local.journey_movie.query}` doit répondre 2xx avec le film TMDB `${local.journey_movie.tmdb_id}` dans `items`. La recherche interroge TMDB à chaque appel : c'est le chemin qu'emprunte l'ajout d'un film à une soirée.
      2. `Parcours - catalogue de l'accueil` : `GET https://${var.api_host}/api/v1/movies/showcase?section=trending` doit répondre 2xx avec au moins un film (`$.items[0].mediaType` vaut `movie`). C'est la première rangée de l'accueil, servie depuis l'instantané que la passe `movie-picker-warm-catalog` recharge toutes les 5 heures.
      3. `Parcours - page de film partagee` : `GET https://${var.web_host}${local.journey_movie.page}` doit répondre 2xx avec `og:type` à `video.movie`. Le document passe par la réécriture `/film/*` de Firebase Hosting vers Cloud Run, puis par l'API, qui lit le film chez TMDB et la coquille du site sur Hosting : un 404 veut dire que TMDB n'a pas répondu, un 5xx que la réécriture ou le service ont échoué.

      **Pourquoi** : les sondes `/health`, `/health/ready` et de la page d'accueil restent vertes quand le service répond mais qu'un parcours est cassé (clé TMDB révoquée, réécriture Hosting perdue, instantané du catalogue vide, coquille illisible). Sans ces trois sondes, ces pannes ne se voyaient que dans Sentry ou par le premier utilisateur qui écrit.

      **Déclenchement** : pour chaque sonde, au moins 2 points de contrôle en échec sur une fenêtre de 30 minutes.

      **Conduite à tenir** :
      1. Lire la condition qui a déclenché, puis rejouer la requête de la sonde concernée avec `curl -sS -i` pour voir le code et le corps.
      2. Recherche ou page de film en échec ensemble : vérifier TMDB (état du service, quota, clé `TMDB_API_KEY` dans Secret Manager). Une panne de TMDB ne demande aucun geste de notre côté, l'alerte se ferme d'elle-même.
      3. Page de film seule : vérifier la réécriture `/film/*` de `infra/firebase-hosting.json` dans la version servie et la journalisation du service `${var.api_service_name}` ; `rollback-front.yml` ou `rollback.yml` si l'échec suit un déploiement.
      4. Catalogue seul : vérifier la dernière exécution du job `movie-picker-warm-catalog` et la readiness de l'API.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "account_throttled" {
  project               = var.project_id
  display_name          = "Compte limite par l'API (429)"
  combiner              = "OR"
  severity              = "WARNING"
  notification_channels = [google_monitoring_notification_channel.email.name]

  alert_strategy {
    auto_close = "3600s"

    notification_rate_limit {
      period = "3600s"
    }
  }

  conditions {
    display_name = "Requête d'un compte connecté refusée en 429, ou connexion bloquée après trop d'échecs"

    condition_matched_log {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${var.api_service_name}\" AND ((jsonPayload.State.StatusCode=429 AND jsonPayload.State.Caller=\"account\") OR jsonPayload.State.\"{OriginalFormat}\"=\"Sign-in refused: too many failed attempts on one account\")"

      label_extractors = {
        path = "EXTRACT(jsonPayload.State.Path)"
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : une ligne du journal de requêtes de l'API (`${var.api_service_name}`) en statut 429 pour un appelant connecté (`jsonPayload.State.Caller = account`), ou l'avertissement `Sign-in refused: too many failed attempts on one account` de `LoginUserHandler`.

      **Pourquoi** : les quotas sont comptés par compte une fois la session lue, par adresse IP sinon. Un 429 anonyme est le plus souvent un robot, sans geste à faire. Un 429 sur un compte veut dire qu'un vrai utilisateur est bloqué (une soirée très active, un quota trop serré) ou qu'un compte est utilisé de façon abusive ; une connexion bloquée veut dire que quelqu'un essaie des mots de passe sur un compte.

      **Déclencheur** : chaque ligne correspondante, au plus une notification par heure.

      **Conduite à tenir** :
      1. Lire le chemin (`path`) porté par la notification et les lignes voisines du journal : une seule route, ou tout le trafic d'un compte.
      2. Quota trop serré pour un usage normal : relever la politique concernée dans `RateLimitingExtensions` (`apps/api-dotnet`).
      3. Connexions bloquées en série : le blocage protège déjà le compte (10 échecs par fenêtre) ; prévenir la personne si elle se manifeste, le journal ne porte ni e-mail ni identifiant.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "avatar_storage_full" {
  project               = var.project_id
  display_name          = "Plafond de photos de profil atteint"
  combiner              = "OR"
  severity              = "WARNING"
  notification_channels = [google_monitoring_notification_channel.email.name]

  alert_strategy {
    auto_close = "3600s"

    notification_rate_limit {
      period = "3600s"
    }
  }

  conditions {
    display_name = "Envoi d'une photo de profil refusé, stockage plein"

    condition_matched_log {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${var.api_service_name}\" AND jsonPayload.State.\"{OriginalFormat}\"=\"Avatar photo refused: {Stored} photos stored for a limit of {Limit}\""

      label_extractors = {
        stored = "EXTRACT(jsonPayload.State.Stored)"
        limit  = "EXTRACT(jsonPayload.State.Limit)"
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : l'avertissement `Avatar photo refused: {Stored} photos stored for a limit of {Limit}` de `AvatarPhotoWriter`, dans le journal du service Cloud Run `${var.api_service_name}`.

      **Pourquoi** : le plafond global de photos de profil protège le quota de stockage de la base. Une fois atteint, tout premier envoi de photo est refusé, pour tous les comptes ; remplacer une photo existante reste possible.

      **Déclencheur** : chaque ligne correspondante, au plus une notification par heure.

      **Conduite à tenir** :
      1. Lire `stored` et `limit` portés par la notification.
      2. Vérifier la place réelle de la base (palier Atlas), puis relever `AvatarPhotoMaxEntries` si elle le permet.
      3. Sinon, supprimer les photos de comptes supprimés ou inactifs avant de rouvrir les envois.
    EOT
    )
  }
}

resource "google_monitoring_alert_policy" "banner_storage_full" {
  project               = var.project_id
  display_name          = "Plafond d'images de bannière atteint"
  combiner              = "OR"
  severity              = "WARNING"
  notification_channels = [google_monitoring_notification_channel.email.name]

  alert_strategy {
    auto_close = "3600s"

    notification_rate_limit {
      period = "3600s"
    }
  }

  conditions {
    display_name = "Import d'une image de bannière refusé, stockage plein"

    condition_matched_log {
      filter = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"${var.api_service_name}\" AND jsonPayload.State.\"{OriginalFormat}\"=\"Banner photo refused: {Stored} photos stored for a limit of {Limit}\""

      label_extractors = {
        stored = "EXTRACT(jsonPayload.State.Stored)"
        limit  = "EXTRACT(jsonPayload.State.Limit)"
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Indicateur** : l'avertissement `Banner photo refused: {Stored} photos stored for a limit of {Limit}` de `ProfileBannerWriter`, dans le journal du service Cloud Run `${var.api_service_name}`.

      **Pourquoi** : le plafond global d'images de bannière protège le quota de stockage de la base. Une fois atteint, toute première image importée est refusée, pour tous les comptes ; remplacer une image existante et choisir l'image d'un film restent possibles.

      **Déclencheur** : chaque ligne correspondante, au plus une notification par heure.

      **Conduite à tenir** :
      1. Lire `stored` et `limit` portés par la notification.
      2. Vérifier la place réelle de la base (palier Atlas), puis relever `BannerPhotoMaxEntries` si elle le permet.
      3. Sinon, supprimer les images de comptes supprimés ou inactifs avant de rouvrir les imports.
    EOT
    )
  }
}
