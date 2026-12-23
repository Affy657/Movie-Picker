locals {
  api_runtime_service_account_email = google_service_account.api_runtime.email
  scheduler_service_account_email   = "${var.scheduler_service_account_name}@${var.project_id}.iam.gserviceaccount.com"
  scheduler_service_account_name    = "projects/${var.project_id}/serviceAccounts/${local.scheduler_service_account_email}"
  github_repository                 = "Affy657/Movie-Picker"
  github_repository_id              = "1166675954"
  secrets_operator_role_id          = "secretsOperator"
  keys_operator_role_id             = "keysOperator"
  bucket_iam_editor_role_id         = "bucketIamEditor"
  bucket_viewer_role_id             = "bucketViewer"
  plan_iam_viewer_role_id           = "planIamViewer"
  api_domain                        = "api.movie-picker.fr"
  scheduler_oidc_audience           = "https://${local.api_domain}"
  scheduled_pass_uri                = "${module.api.uri}/api/v1/scheduler"

  api_secret_names = toset([
    "DATA_PROTECTION_KEY_ENCRYPTION_KEY",
    "DOES_THE_DOG_DIE_API_KEY",
    "GITHUB_TOKEN",
    "KOFI_WEBHOOK_TOKEN",
    "MONGODB_URI",
    "MOVIE_OF_THE_NIGHT_API_KEY",
    "OAUTH_GITHUB_CLIENT_ID",
    "OAUTH_GITHUB_CLIENT_SECRET",
    "OAUTH_GOOGLE_CLIENT_ID",
    "OAUTH_GOOGLE_CLIENT_SECRET",
    "PERSONAL_DATA_MASTER_KEY",
    "RESEND_API_KEY",
    "SENTRY_DSN",
    "TMDB_API_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_PUBLIC_KEY",
  ])
}

resource "google_project_service" "platform" {
  for_each = toset([
    "artifactregistry.googleapis.com",
    "cloudkms.googleapis.com",
    "cloudscheduler.googleapis.com",
    "cloudtasks.googleapis.com",
    "cloudtrace.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "people.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "telemetry.googleapis.com",
  ])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_service_account" "api_runtime" {
  project      = var.project_id
  account_id   = var.api_runtime_service_account_name
  display_name = "Movie Picker API runtime"
  description  = "Runtime identity of the Cloud Run revisions: reads the secrets mounted by deploy.yml, nothing else"
}

resource "google_project_iam_member" "api_runtime_telemetry" {
  for_each = toset(["roles/telemetry.metricsWriter", "roles/telemetry.tracesWriter"])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${local.api_runtime_service_account_email}"

  depends_on = [google_project_service.platform]
}

resource "google_project_iam_member" "api_runtime_monitoring_viewer" {
  project = var.project_id
  role    = "roles/monitoring.viewer"
  member  = "serviceAccount:${local.api_runtime_service_account_email}"
}

resource "google_service_account" "scheduler" {
  project      = var.project_id
  account_id   = var.scheduler_service_account_name
  display_name = "Movie Picker Cloud Scheduler caller"
  description  = "Identity Cloud Scheduler and Cloud Tasks sign their OIDC tokens with when they call the /scheduler routes of the API, which checks the issuer, the audience and this e-mail. No role anywhere."
}

resource "google_cloud_scheduler_job" "event_reminders" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-event-reminders"
  schedule         = "*/30 * * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "300s"

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "300s"
    max_doublings        = 5
    max_retry_duration   = "0s"
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/event-reminders"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

resource "google_cloud_scheduler_job" "recurring_events" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-recurring-events"
  schedule         = "15 3 * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "300s"

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "300s"
    max_doublings        = 5
    max_retry_duration   = "0s"
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/recurring-events"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

resource "google_cloud_scheduler_job" "finished_events" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-finished-events"
  schedule         = "45 3 * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "300s"

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "300s"
    max_doublings        = 5
    max_retry_duration   = "0s"
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/finished-events"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

resource "google_cloud_scheduler_job" "rating_reminders" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-rating-reminders"
  schedule         = "0 10 * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "300s"

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "300s"
    max_doublings        = 5
    max_retry_duration   = "0s"
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/rating-reminders"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

resource "google_cloud_scheduler_job" "warm_catalog" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-warm-catalog"
  schedule         = "20 */5 * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "300s"

  retry_config {
    retry_count          = 3
    min_backoff_duration = "30s"
    max_backoff_duration = "300s"
    max_doublings        = 5
    max_retry_duration   = "0s"
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/warm-catalog"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

resource "google_cloud_scheduler_job" "service_status" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-service-status"
  description      = "Records one sample of the /statut history: site, API and database, every five minutes. No retry: a missed slot is itself the sign that the API did not answer."
  schedule         = "*/5 * * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "60s"

  retry_config {
    retry_count = 0
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/service-status"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

resource "google_cloud_scheduler_job" "notification_outbox" {
  project          = var.project_id
  region           = var.region
  name             = "movie-picker-notification-outbox"
  description      = "Sends the movie night notifications whose delivery right after their write did not finish. No retry: the next minute takes them again."
  schedule         = "* * * * *"
  time_zone        = "Europe/Paris"
  attempt_deadline = "60s"

  retry_config {
    retry_count = 0
  }

  http_target {
    http_method = "POST"
    uri         = "${local.scheduled_pass_uri}/notification-outbox"

    oidc_token {
      service_account_email = google_service_account.scheduler.email
      audience              = local.scheduler_oidc_audience
    }
  }

  depends_on = [google_project_service.platform]
}

module "letterboxd_imports" {
  source = "../../modules/task-queue"

  project_id                  = var.project_id
  location                    = var.region
  name                        = "letterboxd-imports"
  enqueuer_member             = "serviceAccount:${local.api_runtime_service_account_email}"
  caller_service_account_name = google_service_account.scheduler.name
  max_concurrent_dispatches   = 4

  depends_on = [google_project_service.platform, module.terraform]
}

data "google_project" "this" {
  project_id = var.project_id
}

resource "google_resource_manager_lien" "no_delete" {
  parent       = "projects/${data.google_project.this.number}"
  restrictions = ["resourcemanager.projects.delete"]
  origin       = "infra/terraform"
  reason       = "The project holds the production, its backups and the Terraform states: deleting it must be a deliberate two-step gesture, this lien removed first."
}

resource "google_project_iam_audit_config" "secret_manager" {
  project = var.project_id
  service = "secretmanager.googleapis.com"

  audit_log_config {
    log_type = "DATA_READ"
  }

  audit_log_config {
    log_type = "DATA_WRITE"
  }
}

resource "google_project_iam_audit_config" "storage" {
  project = var.project_id
  service = "storage.googleapis.com"

  audit_log_config {
    log_type = "DATA_READ"
  }

  audit_log_config {
    log_type = "DATA_WRITE"
  }
}

resource "google_project_iam_audit_config" "kms" {
  project = var.project_id
  service = "cloudkms.googleapis.com"

  audit_log_config {
    log_type = "DATA_READ"
  }
}

resource "google_logging_project_bucket_config" "audit" {
  project        = var.project_id
  location       = var.region
  bucket_id      = "audit"
  retention_days = 400
  description    = "Data access audit logs of Secret Manager, Cloud KMS and Cloud Storage, who read which secret, opened the personal data key or read a backup, and the head hashes of the administration journal of both stages: kept 400 days here where _Default keeps them 30"
}

resource "google_logging_project_sink" "audit_data_access" {
  project                = var.project_id
  name                   = "audit-data-access"
  destination            = "logging.googleapis.com/${google_logging_project_bucket_config.audit.id}"
  filter                 = "log_id(\"cloudaudit.googleapis.com/data_access\")"
  unique_writer_identity = true
}

resource "google_logging_project_sink" "admin_audit_anchors" {
  project                = var.project_id
  name                   = "admin-audit-anchors"
  description            = "Copies the AdminAudit lines the API writes after each entry of the administration journal, the anchors its chain of hashes is checked against, for as long as the journal keeps its entries (400 days)"
  destination            = "logging.googleapis.com/${google_logging_project_bucket_config.audit.id}"
  filter                 = "resource.type=\"cloud_run_revision\" AND jsonPayload.State.AdminAuditHash:*"
  unique_writer_identity = true
}

module "github" {
  source = "../../modules/github-federation"

  project_id           = var.project_id
  github_repository    = local.github_repository
  github_repository_id = local.github_repository_id
  github_environments = {
    production  = "refs/heads/master"
    staging     = "refs/heads/master"
    infra-apply = "refs/heads/master"
    backup      = "refs/heads/master"
    infra-plan  = ""
  }
}

module "ci" {
  source = "../../modules/workload-identity"

  project_id         = var.project_id
  service_account_id = "movie-picker-ci"
  display_name       = "GitHub Actions deploy"
  description        = "Identity the deployment workflows assume through the GitHub OIDC federation. No key exists for it."
  pool_name          = module.github.pool_name
  subject            = module.github.subjects["production"]

  project_roles = [
    "roles/run.developer",
    "roles/firebasehosting.admin",
    "roles/secretmanager.viewer",
    "roles/serviceusage.serviceUsageConsumer",
  ]
  acts_as_service_accounts = [google_service_account.api_runtime.name]
  image_repositories = {
    api = { location = var.region, repository_id = module.api_images.repository_id, role = "roles/artifactregistry.reader" }
  }

  depends_on = [google_project_service.platform, module.api_secrets]
}

module "backup" {
  source = "../../modules/workload-identity"

  project_id         = var.project_id
  service_account_id = "movie-picker-backup"
  display_name       = "GitHub Actions backup"
  description        = "Identity the backup workflow assumes from the backup environment: reads the database URI and writes the backup bucket, the only two things a dump needs. It deletes nothing outside pending/. No key exists for it."
  pool_name          = module.github.pool_name
  subject            = module.github.subjects["backup"]

  project_roles    = ["roles/serviceusage.serviceUsageConsumer"]
  readable_secrets = [google_secret_manager_secret.backup_database_uri.secret_id]
  bucket_roles = {
    backups_read    = { bucket = google_storage_bucket.backups.name, role = "roles/storage.objectViewer" }
    backups_write   = { bucket = google_storage_bucket.backups.name, role = "roles/storage.objectCreator" }
    backups_pending = { bucket = google_storage_bucket.backups.name, role = "roles/storage.objectAdmin", object_prefix = "pending/" }
  }

  depends_on = [google_project_service.platform, module.api_secrets, google_secret_manager_secret.backup_database_uri]
}

resource "google_project_iam_custom_role" "secrets_operator" {
  project     = var.project_id
  role_id     = local.secrets_operator_role_id
  title       = "Secret Manager operator, payloads excluded"
  description = "Creates, describes and shares secrets, never reads a version itself: what Terraform needs. Not a wall: sharing is setIamPolicy, by which a leaked identity would grant itself secretAccessor, an audit-logged call; the deny policy that would close it needs an organisation (infra/README.md)."
  permissions = [
    "secretmanager.locations.get",
    "secretmanager.locations.list",
    "secretmanager.secrets.create",
    "secretmanager.secrets.delete",
    "secretmanager.secrets.get",
    "secretmanager.secrets.getIamPolicy",
    "secretmanager.secrets.list",
    "secretmanager.secrets.setIamPolicy",
    "secretmanager.secrets.update",
    "secretmanager.versions.get",
    "secretmanager.versions.list",
  ]
}

resource "google_project_iam_custom_role" "keys_operator" {
  project     = var.project_id
  role_id     = local.keys_operator_role_id
  title       = "Cloud KMS operator, use and destruction excluded"
  description = "Creates, describes and shares the encryption keys, never encrypts, decrypts nor destroys a version: what Terraform needs. Sharing is setIamPolicy, the same limit as secretsOperator."
  permissions = [
    "cloudkms.cryptoKeyVersions.get",
    "cloudkms.cryptoKeyVersions.list",
    "cloudkms.cryptoKeys.create",
    "cloudkms.cryptoKeys.get",
    "cloudkms.cryptoKeys.getIamPolicy",
    "cloudkms.cryptoKeys.list",
    "cloudkms.cryptoKeys.setIamPolicy",
    "cloudkms.cryptoKeys.update",
    "cloudkms.keyRings.create",
    "cloudkms.keyRings.get",
    "cloudkms.keyRings.list",
  ]
}

resource "google_project_iam_custom_role" "bucket_iam_editor" {
  project     = var.project_id
  role_id     = local.bucket_iam_editor_role_id
  title       = "Bucket editor, objects excluded"
  description = "Reads and writes the configuration and the IAM policy of a bucket without access to its objects: how Terraform describes the backup bucket and grants a bucket to an identity."
  permissions = [
    "storage.buckets.get",
    "storage.buckets.getIamPolicy",
    "storage.buckets.setIamPolicy",
    "storage.buckets.update",
  ]
}

resource "google_project_iam_custom_role" "bucket_viewer" {
  project     = var.project_id
  role_id     = local.bucket_viewer_role_id
  title       = "Bucket viewer, objects excluded"
  description = "Reads the configuration and the IAM policy of a bucket without access to its objects: what a Terraform plan needs on the backup bucket."
  permissions = [
    "storage.buckets.get",
    "storage.buckets.getIamPolicy",
  ]
}

resource "google_project_iam_custom_role" "plan_iam_viewer" {
  project     = var.project_id
  role_id     = local.plan_iam_viewer_role_id
  title       = "Viewer for a Terraform plan (IAM, keys, logging configuration, task queues)"
  description = "Reads the service accounts, custom roles and IAM policies of the project, its service accounts, its image repository and its encryption keys, plus the log configuration and the task queues infra/terraform describes, their tasks excluded: what a plan refreshes, without the object listing and log reading of roles/iam.securityReviewer and roles/logging.viewer."
  permissions = [
    "artifactregistry.repositories.getIamPolicy",
    "cloudkms.cryptoKeyVersions.get",
    "cloudkms.cryptoKeyVersions.list",
    "cloudkms.cryptoKeys.get",
    "cloudkms.cryptoKeys.getIamPolicy",
    "cloudkms.keyRings.get",
    "cloudtasks.queues.get",
    "cloudtasks.queues.getIamPolicy",
    "iam.roles.get",
    "iam.roles.list",
    "iam.serviceAccounts.get",
    "iam.serviceAccounts.getIamPolicy",
    "iam.serviceAccounts.list",
    "logging.buckets.get",
    "logging.exclusions.get",
    "logging.logMetrics.get",
    "logging.sinks.get",
    "resourcemanager.projects.getIamPolicy",
  ]
}

resource "google_secret_manager_secret" "backup_database_uri" {
  project             = var.project_id
  secret_id           = "MONGODB_BACKUP_URI"
  deletion_protection = true

  replication {
    auto {}
  }
}

resource "google_storage_bucket" "backups" {
  project                     = var.project_id
  name                        = var.backup_bucket
  location                    = var.region
  storage_class               = "STANDARD"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 604800
  }

  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      age            = 30
      matches_prefix = ["mongodb/", "pending/"]
    }
  }

  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      age            = 6
      matches_prefix = ["keys/", "pending/keys/"]
    }
  }

  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      age            = 400
      matches_prefix = ["monthly/"]
    }
  }
}

module "terraform" {
  source = "../../modules/workload-identity"

  project_id         = var.project_id
  service_account_id = "movie-picker-terraform"
  display_name       = "Terraform apply (GitHub Actions)"
  description        = "Identity the Terraform workflow assumes on master to apply infra/terraform. It manages every resource described there, hence its reach; only a job of the infra-apply environment can assume it, an environment no other workflow uses."
  pool_name          = module.github.pool_name
  subject            = module.github.subjects["infra-apply"]

  project_roles = [
    "roles/artifactregistry.admin",
    "roles/cloudscheduler.admin",
    "roles/cloudtasks.queueAdmin",
    "roles/firebasehosting.admin",
    "roles/iam.roleAdmin",
    "roles/iam.serviceAccountAdmin",
    "roles/iam.workloadIdentityPoolAdmin",
    "roles/logging.configWriter",
    "roles/monitoring.editor",
    "roles/resourcemanager.lienModifier",
    "roles/resourcemanager.projectIamAdmin",
    "roles/run.admin",
    "roles/serviceusage.serviceUsageAdmin",
    "projects/${var.project_id}/roles/${local.secrets_operator_role_id}",
    "projects/${var.project_id}/roles/${local.keys_operator_role_id}",
  ]
  acts_as_service_accounts = [google_service_account.api_runtime.name, local.scheduler_service_account_name]
  bucket_roles = {
    state          = { bucket = var.state_bucket, role = "roles/storage.objectAdmin" }
    state_policy   = { bucket = var.state_bucket, role = "projects/${var.project_id}/roles/${local.bucket_iam_editor_role_id}" }
    backups_policy = { bucket = google_storage_bucket.backups.name, role = "projects/${var.project_id}/roles/${local.bucket_iam_editor_role_id}" }
  }

  depends_on = [
    google_project_service.platform,
    google_service_account.scheduler,
    google_project_iam_custom_role.secrets_operator,
    google_project_iam_custom_role.keys_operator,
    google_project_iam_custom_role.bucket_iam_editor,
  ]
}

module "terraform_plan" {
  source = "../../modules/workload-identity"

  project_id         = var.project_id
  service_account_id = "movie-picker-terraform-plan"
  display_name       = "Terraform plan (GitHub Actions)"
  description        = "Read-only identity the Terraform workflow assumes on a pull request to plan infra/terraform against production, without the lock. It reads every resource described there and no object of any bucket but the states."
  pool_name          = module.github.pool_name
  subject            = module.github.subjects["infra-plan"]

  project_roles = [
    "roles/artifactregistry.reader",
    "roles/cloudscheduler.viewer",
    "roles/firebasehosting.viewer",
    "roles/iam.workloadIdentityPoolViewer",
    "roles/monitoring.viewer",
    "roles/run.viewer",
    "roles/secretmanager.viewer",
    "roles/serviceusage.serviceUsageConsumer",
    "projects/${var.project_id}/roles/${local.plan_iam_viewer_role_id}",
  ]
  bucket_roles = {
    state          = { bucket = var.state_bucket, role = "roles/storage.objectViewer" }
    state_policy   = { bucket = var.state_bucket, role = "projects/${var.project_id}/roles/${local.bucket_viewer_role_id}" }
    backups_policy = { bucket = google_storage_bucket.backups.name, role = "projects/${var.project_id}/roles/${local.bucket_viewer_role_id}" }
  }

  depends_on = [
    google_project_service.platform,
    google_project_iam_custom_role.bucket_viewer,
    google_project_iam_custom_role.plan_iam_viewer,
  ]
}

module "api_images" {
  source = "../../modules/artifact-registry"

  project_id    = var.project_id
  location      = var.region
  repository_id = "movie-picker"
}

module "api_secrets" {
  source = "../../modules/secrets"

  project_id      = var.project_id
  names           = local.api_secret_names
  accessor_member = "serviceAccount:${local.api_runtime_service_account_email}"
}

module "personal_data_key" {
  source = "../../modules/personal-data-key"

  project_id       = var.project_id
  location         = var.region
  key_ring_name    = "movie-picker"
  decrypter_member = "serviceAccount:${local.api_runtime_service_account_email}"

  depends_on = [google_project_service.platform, module.terraform]
}

module "api" {
  source = "../../modules/cloud-run-api"

  project_id            = var.project_id
  location              = var.region
  name                  = "movie-picker-api"
  service_account_email = local.api_runtime_service_account_email
  domain                = local.api_domain
  secret_env            = local.api_secret_names
  max_instance_count    = 5

  plain_env = {
    SENTRY_ENVIRONMENT = "production"
    EMAIL_PROVIDER     = "resend"
  }
}

resource "google_project_service" "firebase" {
  for_each = toset(["firebase.googleapis.com", "firebasehosting.googleapis.com"])

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_firebase_project" "this" {
  provider = google-beta

  project    = var.project_id
  depends_on = [google_project_service.firebase]
}

module "web" {
  source = "../../modules/web-hosting"

  project_id       = google_firebase_project.this.project
  site_id          = "movie-picker-web"
  custom_domain    = "www.movie-picker.fr"
  redirect_domains = ["movie-picker.fr"]
}

module "web_legacy" {
  source = "../../modules/web-hosting"

  project_id    = google_firebase_project.this.project
  site_id       = "movie-picker-web-legacy"
  custom_domain = "web.movie-picker.fr"
}

moved {
  from = module.web.google_firebase_hosting_custom_domain.redirect["web.movie-picker.fr"]
  to   = module.web_legacy.google_firebase_hosting_custom_domain.this[0]
}

module "monitoring" {
  source = "../../modules/monitoring"

  project_id       = var.project_id
  alert_email      = var.alert_email
  alert_sms_number = var.alert_sms_number
  api_host         = local.api_domain
  staging_api_host = "api.staging.movie-picker.fr"
  web_host         = "www.movie-picker.fr"
  api_service_name = module.api.name
  backup_bucket    = google_storage_bucket.backups.name
}
