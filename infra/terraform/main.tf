terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }

  backend "s3" {
    bucket         = "blackdog-terraform-state"
    key            = "infrastructure/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "blackdog-terraform-locks"
    encrypt        = true
  }
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = {
      Project     = "blackdog"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

locals {
  prefix = "blackdog-${var.environment}"
}

module "vpc" {
  source = "./modules/vpc"

  prefix      = local.prefix
  environment = var.environment
  aws_region  = var.aws_region
}

module "database" {
  source = "./modules/database"

  prefix            = local.prefix
  environment       = var.environment
  db_instance_class = var.db_instance_class
  vpc_id            = module.vpc.vpc_id
  private_subnet_ids = module.vpc.private_subnet_ids
  api_security_group_id    = module.vpc.api_security_group_id
  worker_security_group_id = module.vpc.worker_security_group_id
}

module "cache" {
  source = "./modules/cache"

  prefix             = local.prefix
  environment        = var.environment
  vpc_id             = module.vpc.vpc_id
  private_subnet_ids = module.vpc.private_subnet_ids
  api_security_group_id    = module.vpc.api_security_group_id
  worker_security_group_id = module.vpc.worker_security_group_id
}

module "storage" {
  source = "./modules/storage"

  prefix      = local.prefix
  environment = var.environment
  domain_name = var.domain_name
}

module "compute" {
  source = "./modules/compute"

  prefix               = local.prefix
  environment          = var.environment
  aws_region           = var.aws_region
  vpc_id               = module.vpc.vpc_id
  public_subnet_ids    = module.vpc.public_subnet_ids
  private_subnet_ids   = module.vpc.private_subnet_ids
  api_security_group_id    = module.vpc.api_security_group_id
  worker_security_group_id = module.vpc.worker_security_group_id
  database_url         = module.database.database_url
  redis_url            = module.cache.redis_url
  s3_bucket_arn        = module.storage.s3_bucket_arn
  s3_bucket_name       = module.storage.s3_bucket_name
}
