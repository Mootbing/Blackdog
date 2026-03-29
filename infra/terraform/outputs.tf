output "database_url" {
  description = "PostgreSQL connection URL"
  value       = module.database.database_url
  sensitive   = true
}

output "redis_url" {
  description = "Redis connection URL"
  value       = module.cache.redis_url
  sensitive   = true
}

output "s3_bucket_name" {
  description = "S3 bucket name for assets"
  value       = module.storage.s3_bucket_name
}

output "cdn_domain" {
  description = "CloudFront distribution domain name"
  value       = module.storage.cdn_domain
}

output "api_url" {
  description = "API load balancer URL"
  value       = module.compute.api_url
}
