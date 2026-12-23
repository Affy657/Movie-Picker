output "key_name" {
  description = "Full resource name of the key, the --key the master key is sealed with and the PERSONAL_DATA_KMS_KEY deploy.yml gives the API."
  value       = google_kms_crypto_key.this.id
}
