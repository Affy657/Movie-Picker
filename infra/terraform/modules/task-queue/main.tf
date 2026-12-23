resource "google_cloud_tasks_queue" "this" {
  project  = var.project_id
  location = var.location
  name     = var.name

  rate_limits {
    max_concurrent_dispatches = var.max_concurrent_dispatches
    max_dispatches_per_second = var.max_dispatches_per_second
  }

  retry_config {
    max_attempts       = 30
    max_retry_duration = "1800s"
    min_backoff        = "10s"
    max_backoff        = "60s"
    max_doublings      = 3
  }
}

resource "google_cloud_tasks_queue_iam_member" "enqueuer" {
  project  = var.project_id
  location = var.location
  name     = google_cloud_tasks_queue.this.name
  role     = "roles/cloudtasks.enqueuer"
  member   = var.enqueuer_member
}

resource "google_service_account_iam_member" "enqueuer_signs_as_caller" {
  service_account_id = var.caller_service_account_name
  role               = "roles/iam.serviceAccountUser"
  member             = var.enqueuer_member
}
