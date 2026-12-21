locals {
  slo_window_days          = 28
  slo_window_hours         = local.slo_window_days * 24
  availability_goal        = 0.995
  latency_goal             = 0.95
  user_requests_metric     = "api_user_requests"
  user_server_errors       = "api_user_server_errors"
  user_requests_series     = "metric.type=\"logging.googleapis.com/user/${local.user_requests_metric}\" AND resource.type=\"cloud_run_revision\""
  user_server_error_series = "metric.type=\"logging.googleapis.com/user/${local.user_server_errors}\" AND resource.type=\"cloud_run_revision\""
  user_latency_series      = "metric.type=\"logging.googleapis.com/user/${local.user_latency_metric}\" AND resource.type=\"cloud_run_revision\""

  objectives = {
    availability = {
      name  = "disponibilité"
      error = 1 - local.availability_goal
      goal  = "${local.availability_goal * 100} % des requêtes utilisateur sans erreur serveur (5xx)"
      slo   = google_monitoring_slo.availability.id
      check = "Ouvrir Sentry (projet `${var.api_service_name}`) : l'exception est regroupée en issue avec sa release. Vérifier `https://${var.api_host}/health/ready` : une base injoignable produit des 5xx en rafale."
    }
    latency = {
      name  = "latence"
      error = 1 - local.latency_goal
      goal  = "${local.latency_goal * 100} % des requêtes utilisateur servies en moins de ${local.latency_threshold_ms} ms"
      slo   = google_monitoring_slo.latency.id
      check = "Lire les traces lentes dans Cloud Trace (service `movie-picker-api`) : la route, MongoDB, TMDB ou le cache y apparaissent avec leur durée. Vérifier le nombre d'instances Cloud Run et la latence de MongoDB Atlas."
    }
  }

  burn_speeds = {
    fast = {
      label          = "rapide"
      severity       = "ERROR"
      budget_share   = 0.02
      long_window    = 3600
      short_window   = 300
      long_wording   = "1 heure"
      short_wording  = "5 minutes"
      budget_wording = "2 %"
    }
    slow = {
      label          = "lente"
      severity       = "WARNING"
      budget_share   = 0.05
      long_window    = 21600
      short_window   = 1800
      long_wording   = "6 heures"
      short_wording  = "30 minutes"
      budget_wording = "5 %"
    }
  }

  burn_alerts = {
    for pair in setproduct(keys(local.objectives), keys(local.burn_speeds)) :
    "${pair[0]}_${pair[1]}" => merge(local.objectives[pair[0]], local.burn_speeds[pair[1]], {
      rate      = local.burn_speeds[pair[1]].budget_share * local.slo_window_hours * 3600 / local.burn_speeds[pair[1]].long_window
      bad_share = floor(local.objectives[pair[0]].error * local.burn_speeds[pair[1]].budget_share * local.slo_window_hours * 3600 / local.burn_speeds[pair[1]].long_window * 1000 + 0.5) / 10
    })
  }
}

resource "google_logging_metric" "api_user_requests" {
  project     = var.project_id
  name        = local.user_requests_metric
  description = "Requests Cloud Run logs for ${var.api_service_name}, with the same exclusions as ${local.user_latency_metric}: the denominator of the availability objective, counted at the edge so that a crashed or timed out instance still counts."
  filter      = local.user_request_log_filter

  metric_descriptor {
    metric_kind  = "DELTA"
    value_type   = "INT64"
    unit         = "1"
    display_name = "API - requêtes utilisateur"
  }
}

resource "google_logging_metric" "api_user_server_errors" {
  project     = var.project_id
  name        = local.user_server_errors
  description = "Requests of ${local.user_requests_metric} answered with a 5xx status: the requests that consume the availability budget."
  filter      = "${local.user_request_log_filter} AND httpRequest.status>=500"

  metric_descriptor {
    metric_kind  = "DELTA"
    value_type   = "INT64"
    unit         = "1"
    display_name = "API - erreurs serveur des requêtes utilisateur"
  }
}

resource "google_monitoring_custom_service" "api" {
  project      = var.project_id
  service_id   = var.api_service_name
  display_name = "API Movie Picker"
}

resource "google_monitoring_slo" "availability" {
  project             = var.project_id
  service             = google_monitoring_custom_service.api.service_id
  slo_id              = "availability"
  display_name        = "Disponibilité : ${local.availability_goal * 100} % sans 5xx sur ${local.slo_window_days} jours"
  goal                = local.availability_goal
  rolling_period_days = local.slo_window_days

  request_based_sli {
    good_total_ratio {
      bad_service_filter   = local.user_server_error_series
      total_service_filter = local.user_requests_series
    }
  }

  depends_on = [google_logging_metric.api_user_requests, google_logging_metric.api_user_server_errors]
}

resource "google_monitoring_slo" "latency" {
  project             = var.project_id
  service             = google_monitoring_custom_service.api.service_id
  slo_id              = "latency"
  display_name        = "Latence : ${local.latency_goal * 100} % sous ${local.latency_threshold_ms} ms sur ${local.slo_window_days} jours"
  goal                = local.latency_goal
  rolling_period_days = local.slo_window_days

  request_based_sli {
    distribution_cut {
      distribution_filter = local.user_latency_series

      range {
        max = local.latency_threshold_ms / 1000
      }
    }
  }

  depends_on = [google_logging_metric.api_user_latencies]
}

resource "google_monitoring_alert_policy" "error_budget_burn" {
  for_each = local.burn_alerts

  project               = var.project_id
  display_name          = "API - budget d'erreur de ${each.value.name} consommé (${each.value.label})"
  combiner              = "AND"
  severity              = each.value.severity
  notification_channels = local.channels

  alert_strategy {
    auto_close = "1800s"
  }

  conditions {
    display_name = "Consommation plus de ${each.value.rate} fois l'allure tenable sur ${each.value.long_wording}"

    condition_threshold {
      filter          = "select_slo_burn_rate(\"${each.value.slo}\", \"${each.value.long_window}s\")"
      comparison      = "COMPARISON_GT"
      threshold_value = each.value.rate
      duration        = "0s"

      trigger {
        count = 1
      }
    }
  }

  conditions {
    display_name = "Consommation plus de ${each.value.rate} fois l'allure tenable sur ${each.value.short_wording}"

    condition_threshold {
      filter          = "select_slo_burn_rate(\"${each.value.slo}\", \"${each.value.short_window}s\")"
      comparison      = "COMPARISON_GT"
      threshold_value = each.value.rate
      duration        = "0s"

      trigger {
        count = 1
      }
    }
  }

  documentation {
    mime_type = "text/markdown"
    content = chomp(<<-EOT
      **Objectif** : ${each.value.goal}, sur ${local.slo_window_days} jours glissants. Le budget d'erreur est la part qui reste permise : ${each.value.error * 100} % des requêtes.

      **Déclenchement** : le budget part plus de ${each.value.rate} fois plus vite que l'allure qui le ferait durer ${local.slo_window_days} jours, à la fois sur ${each.value.long_wording} et sur les ${each.value.short_wording} les plus récentes. À cette allure, ${each.value.budget_wording} du budget du mois partent en ${each.value.long_wording}. La fenêtre longue écarte un pic isolé, la fenêtre courte referme l'alerte dès que la consommation s'arrête.

      **Seuil en clair** : l'alerte part quand plus de ${each.value.bad_share} % des requêtes des deux fenêtres manquent l'objectif. Le trafic est faible (110 815 requêtes utilisateur du 2026-11-07 au 2026-12-07, environ 150 par heure) : la nuit, quelques requêtes suffisent à franchir ce seuil, c'est le prix d'une alerte qui ne dépend pas du volume.

      **Conduite à tenir** : ${each.value.check} Le budget restant se lit dans Cloud Monitoring, Services, `API Movie Picker`.
    EOT
    )
  }
}
