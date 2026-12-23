variable "project_id" {
  description = "Project that owns the key ring."
  type        = string
}

variable "location" {
  description = "Region of the key ring, the one of the service that calls it at each start."
  type        = string
}

variable "key_ring_name" {
  description = "Name of the key ring, one per stage. A key ring can never be deleted nor its name taken again."
  type        = string
}

variable "decrypter_member" {
  description = "IAM member allowed to open the master key, the runtime identity of the API (serviceAccount:...). It decrypts only: sealing a master key is a gesture of the project owner."
  type        = string
}
