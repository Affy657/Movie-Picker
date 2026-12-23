variable "project_id" {
  description = "Project that owns the queue."
  type        = string
}

variable "location" {
  description = "Region of the queue."
  type        = string
}

variable "name" {
  description = "Name of the queue, the one deploy.yml gives the API."
  type        = string
}

variable "enqueuer_member" {
  description = "IAM member allowed to add tasks to this queue only, the runtime identity of the API (serviceAccount:...)."
  type        = string
}

variable "caller_service_account_name" {
  description = "Service account (projects/.../serviceAccounts/...) whose OIDC token the tasks carry when they call the API back."
  type        = string
}

variable "max_concurrent_dispatches" {
  description = "Tasks running at the same time. Each one searches titles in the TMDB catalogue, whose request budget the whole API shares."
  type        = number
}

variable "max_dispatches_per_second" {
  description = "Tasks started per second."
  type        = number
  default     = 5
}
