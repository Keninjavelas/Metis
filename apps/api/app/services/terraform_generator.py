"""
Terraform Generator

Generates executable Terraform code from architecture outputs instead of just documents.
This transforms Metis from a documentation generator to an infrastructure orchestrator.
"""

import re
from typing import Any

from app.schemas.domain import ArchitectureOutput, RequirementsExtraction
from app.services.gitops_generator import GitOpsGenerator
from app.services.rollback_engine import RollbackEngine


def _hcl_identifier(raw: str, fallback: str = "resource") -> str:
    cleaned = re.sub(r"[^a-z0-9_-]+", "-", (raw or "").strip().lower()).strip("-_")
    if not cleaned or not cleaned[0].isalpha():
        cleaned = f"{fallback}-{cleaned}" if cleaned else fallback
    return cleaned


def detect_cloud_provider(
    architecture: ArchitectureOutput | dict[str, Any] | None = None,
    requirements: RequirementsExtraction | dict[str, Any] | None = None,
    brief: str = "",
) -> str:
    """Resolve the target cloud provider ('aws', 'azure', or 'gcp') without hardcoding AWS."""
    candidates: list[str] = []
    if architecture is not None:
        raw_provider = (
            architecture.get("infrastructure_provider")
            if isinstance(architecture, dict)
            else getattr(architecture, "infrastructure_provider", None)
        )
        if isinstance(raw_provider, str) and raw_provider.strip():
            norm = raw_provider.strip().lower()
            if norm in {"aws", "azure", "gcp"}:
                return norm
            candidates.append(norm)
        deployment = (
            architecture.get("deployment_model", "")
            if isinstance(architecture, dict)
            else getattr(architecture, "deployment_model", "")
        )
        if deployment:
            candidates.append(str(deployment))

    if requirements is not None:
        constraints = (
            requirements.get("constraints", [])
            if isinstance(requirements, dict)
            else getattr(requirements, "constraints", [])
        )
        candidates.extend(str(c) for c in (constraints or []))

    if brief:
        candidates.append(brief)

    combined = " ".join(candidates).lower()
    if any(tok in combined for tok in ("azure", "aks", "azurerm", "app service", "cosmos db")):
        return "azure"
    if any(tok in combined for tok in ("gcp", "google cloud", "cloud run", "gke", "bigquery", "cloud sql")):
        return "gcp"
    return "aws"


class TerraformGenerator:
    """Generates Terraform HCL code from architecture outputs."""

    def __init__(self):
        self.provider_templates = {
            "aws": self._generate_aws_terraform,
            "azure": self._generate_azure_terraform,
            "gcp": self._generate_gcp_terraform,
        }

    def generate(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        provider: str = "aws",
        context: dict[str, Any] | None = None,
    ) -> str:
        """
        Generate Terraform code for the given architecture.
        """
        normalized = (provider or "aws").strip().lower()
        generator = self.provider_templates.get(normalized, self._generate_aws_terraform)
        return generator(architecture, requirements, context)

    def generate_package(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        provider: str = "aws",
        project_name: str = "metis-project",
        context: dict[str, Any] | None = None,
    ) -> dict[str, str]:
        """
        Generates full infrastructure package: main.tf, rollback.tf, and argocd-app.yaml.
        """
        main_tf = self.generate(architecture, requirements, provider, context)
        rollback_tf = RollbackEngine.generate_rollback_tf(main_tf)
        argocd_manifest = GitOpsGenerator.generate_argocd_app(project_name)
        return {
            "main.tf": main_tf,
            "rollback.tf": rollback_tf,
            "argocd-app.yaml": argocd_manifest,
        }

    def _generate_aws_terraform(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        context: dict[str, Any] | None = None,
    ) -> str:
        """Generate AWS Terraform configuration."""
        terraform_code = []

        # Provider configuration
        terraform_code.append(self._aws_provider_block())

        # VPC and networking
        terraform_code.append(self._aws_vpc_block(architecture))

        # Shared ECS cluster
        terraform_code.append(self._aws_ecs_cluster_block())

        # Services
        service_ids: list[str] = []
        seen_services: set[str] = set()
        for idx, service in enumerate(architecture.services):
            svc_dict = service if isinstance(service, dict) else {"name": getattr(service, "name", f"service-{idx}")}
            svc_id = _hcl_identifier(str(svc_dict.get("name", f"service-{idx}")), f"service-{idx}")
            if svc_id in seen_services:
                svc_id = f"{svc_id}-{idx}"
            seen_services.add(svc_id)
            service_ids.append(svc_id)
            terraform_code.append(self._aws_service_block(svc_dict, svc_id))

        # Datastores
        has_rds = False
        for idx, datastore in enumerate(architecture.datastores):
            ds_str = datastore.get("name", str(datastore)) if isinstance(datastore, dict) else str(datastore)
            if "postgres" in ds_str.lower() or "sql" in ds_str.lower():
                if has_rds:
                    continue
                has_rds = True
            terraform_code.append(self._aws_datastore_block(datastore, idx))

        # Load balancer
        terraform_code.append(self._aws_load_balancer_block(architecture))

        # Auto-scaling
        if service_ids:
            terraform_code.append(self._aws_autoscaling_block(architecture, primary_service=service_ids[0]))

        # Security groups
        terraform_code.append(self._aws_security_groups_block(architecture))

        # Outputs
        terraform_code.append(self._aws_outputs_block(architecture, has_rds=has_rds))

        return "\n\n".join(terraform_code)

    def _aws_provider_block(self) -> str:
        return """terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
  required_version = ">= 1.0"
}

provider "aws" {
  region = var.aws_region
}

variable "aws_region" {
  description = "AWS region for deployment"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Environment name"
  type        = string
  default     = "production"
}

variable "project_name" {
  description = "Project name"
  type        = string
}"""

    def _aws_vpc_block(self, architecture: ArchitectureOutput) -> str:
        return """# VPC and Networking
resource "aws_vpc" "main" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "${var.project_name}-vpc"
    Environment = var.environment
  }
}

resource "aws_subnet" "public" {
  count                   = 3
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.0.${count.index}.0/24"
  availability_zone       = data.aws_availability_zones.available.names[count.index]
  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.project_name}-public-subnet-${count.index}"
    Environment = var.environment
  }
}

resource "aws_subnet" "private" {
  count             = 3
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.${count.index + 10}.0/24"
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name        = "${var.project_name}-private-subnet-${count.index}"
    Environment = var.environment
  }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name        = "${var.project_name}-igw"
    Environment = var.environment
  }
}

resource "aws_nat_gateway" "main" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public[0].id

  tags = {
    Name        = "${var.project_name}-nat"
    Environment = var.environment
  }

  depends_on = [aws_internet_gateway.main]
}

resource "aws_eip" "nat" {
  domain = "vpc"

  tags = {
    Name = "${var.project_name}-nat-eip"
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}"""

    def _aws_ecs_cluster_block(self) -> str:
        return """# ECS Cluster
resource "aws_ecs_cluster" "main" {
  name = "${var.project_name}-cluster"

  tags = {
    Name        = "${var.project_name}-cluster"
    Environment = var.environment
  }
}"""

    def _aws_service_block(self, service: dict, service_name: str | None = None) -> str:
        service_name = service_name or _hcl_identifier(str(service.get("name", "service")), "service")
        return f"""# Service: {service.get('name')}
resource "aws_ecs_task_definition" "{service_name}" {{
  family                   = "{service_name}"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "512"
  memory                   = "1024"

  container_definitions = jsonencode([
    {{
      name      = "{service_name}"
      image     = "${{var.project_name}}/{service_name}:latest"
      cpu       = 256
      memory    = 512
      essential = true
      portMappings = [
        {{
          containerPort = 8080
          protocol      = "tcp"
        }}
      ]
      logConfiguration = {{
        logDriver = "awslogs"
        options = {{
          "awslogs-group"         = aws_cloudwatch_log_group.{service_name}.name
          "awslogs-region"        = var.aws_region
          "awslogs-stream-prefix" = "{service_name}"
        }}
      }}
    }}
  ])

  tags = {{
    Name        = "${{var.project_name}}-{service_name}"
    Environment = var.environment
  }}
}}

resource "aws_ecs_service" "{service_name}" {{
  name            = "{service_name}"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.{service_name}.arn
  desired_count   = 2
  launch_type     = "FARGATE"

  network_configuration {{
    subnets          = aws_subnet.private[*].id
    security_groups  = [aws_security_group.service.id]
    assign_public_ip = false
  }}

  load_balancer {{
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "{service_name}"
    container_port   = 8080
  }}

  depends_on = [aws_lb_listener.main]
}}

resource "aws_cloudwatch_log_group" "{service_name}" {{
  name              = "/ecs/${{var.project_name}}/{service_name}"
  retention_in_days = 7

  tags = {{
    Name        = "${{var.project_name}}-{service_name}-logs"
    Environment = var.environment
  }}
}}"""

    def _aws_datastore_block(self, datastore: Any, index: int = 0) -> str:
        if isinstance(datastore, dict):
            datastore_str = datastore.get("name", str(datastore))
        else:
            datastore_str = str(datastore)
        datastore_name = _hcl_identifier(datastore_str, f"datastore-{index}")
        if "postgres" in datastore_str.lower() or "sql" in datastore_str.lower():
            return f"""# Datastore: {datastore_str}
resource "aws_db_subnet_group" "main" {{
  name       = "${{var.project_name}}-db-subnets"
  subnet_ids = aws_subnet.private[*].id

  tags = {{
    Name        = "${{var.project_name}}-db-subnets"
    Environment = var.environment
  }}
}}

resource "aws_rds_cluster" "main" {{
  engine                = "aurora-postgresql"
  engine_version        = "15.4"
  database_name         = replace("${{var.project_name}}_db", "-", "_")
  master_username       = "admin"
  master_password       = random_password.db_password.result
  vpc_security_group_ids = [aws_security_group.database.id]
  db_subnet_group_name   = aws_db_subnet_group.main.name
  storage_encrypted      = true

  skip_final_snapshot       = false
  final_snapshot_identifier = "${{var.project_name}}-{datastore_name}-final-snapshot"

  tags = {{
    Name        = "${{var.project_name}}-{datastore_name}"
    Environment = var.environment
  }}
}}

resource "random_password" "db_password" {{
  length           = 32
  special          = true
  override_special = "!#$%&*()-_=+[]{{}}<>?"
}}"""
        elif "redis" in datastore_str.lower():
            return f"""# Datastore: {datastore_str}
resource "aws_elasticache_subnet_group" "main" {{
  name       = "${{var.project_name}}-redis-subnets"
  subnet_ids = aws_subnet.private[*].id
}}

resource "aws_elasticache_cluster" "{datastore_name}" {{
  cluster_id           = "${{var.project_name}}-{datastore_name}"
  engine               = "redis"
  node_type            = "cache.t3.medium"
  num_cache_nodes      = 1
  parameter_group_name = "default.redis7"
  port                 = 6379
  security_group_ids   = [aws_security_group.database.id]
  subnet_group_name    = aws_elasticache_subnet_group.main.name

  tags = {{
    Name        = "${{var.project_name}}-{datastore_name}"
    Environment = var.environment
  }}
}}"""
        else:
            return f"""# Datastore: {datastore_str}
# Custom datastore configuration needed for {datastore_str}"""

    def _aws_load_balancer_block(self, architecture: ArchitectureOutput) -> str:
        return """# Load Balancer
resource "aws_lb" "main" {
  name               = "${var.project_name}-alb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.lb.id]
  subnets            = aws_subnet.public[*].id

  enable_deletion_protection = false

  tags = {
    Name        = "${var.project_name}-alb"
    Environment = var.environment
  }
}

resource "aws_lb_target_group" "api" {
  name        = "${var.project_name}-tg"
  port        = 8080
  protocol    = "HTTP"
  vpc_id      = aws_vpc.main.id
  target_type = "ip"

  health_check {
    enabled             = true
    healthy_threshold   = 2
    interval            = 30
    matcher             = "200"
    path                = "/health"
    timeout             = 5
    unhealthy_threshold = 3
  }

  tags = {
    Name        = "${var.project_name}-tg"
    Environment = var.environment
  }
}

resource "aws_lb_listener" "main" {
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}"""

    def _aws_autoscaling_block(self, architecture: ArchitectureOutput, primary_service: str = "api") -> str:
        return f"""# Auto Scaling
resource "aws_appautoscaling_target" "main" {{
  max_capacity       = 10
  min_capacity       = 2
  resource_id        = "service/${{aws_ecs_cluster.main.name}}/${{aws_ecs_service.{primary_service}.name}}"
  scalable_dimension = "ecs:service:DesiredCount"
  service_namespace  = "ecs"
}}

resource "aws_appautoscaling_policy" "cpu" {{
  name               = "${{var.project_name}}-cpu-autoscaling"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.main.resource_id
  scalable_dimension = aws_appautoscaling_target.main.scalable_dimension
  service_namespace  = aws_appautoscaling_target.main.service_namespace

  target_tracking_scaling_policy_configuration {{
    predefined_metric_specification {{
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }}
    target_value       = 70.0
    scale_in_cooldown  = 300
    scale_out_cooldown = 60
  }}
}}"""

    def _aws_security_groups_block(self, architecture: ArchitectureOutput) -> str:
        return """# Security Groups
resource "aws_security_group" "lb" {
  name        = "${var.project_name}-lb-sg"
  description = "Security group for load balancer"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-lb-sg"
    Environment = var.environment
  }
}

resource "aws_security_group" "service" {
  name        = "${var.project_name}-service-sg"
  description = "Security group for ECS services"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.lb.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-service-sg"
    Environment = var.environment
  }
}

resource "aws_security_group" "database" {
  name        = "${var.project_name}-database-sg"
  description = "Security group for databases"
  vpc_id      = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.service.id]
  }

  ingress {
    from_port       = 6379
    to_port         = 6379
    protocol        = "tcp"
    security_groups = [aws_security_group.service.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-database-sg"
    Environment = var.environment
  }
}"""

    def _aws_outputs_block(self, architecture: ArchitectureOutput, has_rds: bool = False) -> str:
        db_output = (
            """
output "database_endpoint" {
  description = "Endpoint of the database"
  value       = aws_rds_cluster.main.endpoint
}
"""
            if has_rds
            else ""
        )
        return f"""# Outputs
output "load_balancer_url" {{
  description = "URL of the load balancer"
  value       = aws_lb.main.dns_name
}}

output "vpc_id" {{
  description = "ID of the VPC"
  value       = aws_vpc.main.id
}}
{db_output}
output "ecs_cluster_id" {{
  description = "ID of the ECS cluster"
  value       = aws_ecs_cluster.main.id
}}"""

    def _generate_azure_terraform(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        context: dict[str, Any] | None = None,
    ) -> str:
        """Generate production-grade Azure Terraform configuration (encryption at rest & least-privilege NSGs)."""
        del requirements, context
        blocks: list[str] = [
            """terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
  required_version = ">= 1.0"
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy = false
    }
  }
}

data "azurerm_client_config" "current" {}

variable "azure_region" {
  description = "Azure region for deployment"
  type        = string
  default     = "eastus2"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "production"
}

variable "project_name" {
  description = "Project name used for Azure resource naming"
  type        = string
  default     = "metis-project"
}

variable "sql_admin_login" {
  description = "Administrator login for Azure SQL"
  type        = string
  default     = "metisadmin"
}

variable "sql_admin_password" {
  description = "Administrator password for Azure SQL (supply via TF_VAR_sql_admin_password)"
  type        = string
  sensitive   = true
}

resource "azurerm_resource_group" "main" {
  name     = "${var.project_name}-${var.environment}-rg"
  location = var.azure_region

  tags = {
    Environment = var.environment
    Project     = var.project_name
    ManagedBy   = "Metis"
  }
}""",
            """resource "azurerm_virtual_network" "main" {
  name                = "${var.project_name}-vnet"
  address_space       = ["10.10.0.0/16"]
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}

resource "azurerm_subnet" "app" {
  name                 = "app-subnet"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.10.1.0/24"]

  delegation {
    name = "app-service-delegation"
    service_delegation {
      name    = "Microsoft.Web/serverFarms"
      actions = ["Microsoft.Network/virtualNetworks/subnets/action"]
    }
  }
}

resource "azurerm_subnet" "data" {
  name                 = "data-subnet"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.10.2.0/24"]
}

resource "azurerm_network_security_group" "main" {
  name                = "${var.project_name}-nsg"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name

  security_rule {
    name                       = "AllowHttpsInbound"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_range     = "443"
    source_address_prefix      = "10.10.0.0/16"
    destination_address_prefix = "*"
  }

  security_rule {
    name                       = "DenyAllInbound"
    priority                   = 4096
    direction                  = "Inbound"
    access                     = "Deny"
    protocol                   = "*"
    source_port_range          = "*"
    destination_port_range     = "*"
    source_address_prefix      = "*"
    destination_address_prefix = "*"
  }

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}

resource "azurerm_subnet_network_security_group_association" "app" {
  subnet_id                 = azurerm_subnet.app.id
  network_security_group_id = azurerm_network_security_group.main.id
}""",
            """resource "azurerm_key_vault" "main" {
  name                       = "${substr(replace(var.project_name, "/[^a-z0-9]/", ""), 0, 14)}kv01"
  location                   = azurerm_resource_group.main.location
  resource_group_name        = azurerm_resource_group.main.name
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  purge_protection_enabled   = true
  soft_delete_retention_days = 90

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}

resource "azurerm_service_plan" "main" {
  name                = "${var.project_name}-asp"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  os_type             = "Linux"
  sku_name            = "P1v3"

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}""",
        ]

        seen_services: set[str] = set()
        raw_services = architecture.services or [{"name": "core-api"}]
        for idx, service in enumerate(raw_services):
            svc_dict = service if isinstance(service, dict) else {"name": getattr(service, "name", f"service-{idx}")}
            svc_id = _hcl_identifier(str(svc_dict.get("name", f"service-{idx}")), f"service-{idx}").replace("-", "_")
            if svc_id in seen_services:
                svc_id = f"{svc_id}_{idx}"
            seen_services.add(svc_id)
            blocks.append(
                f"""resource "azurerm_linux_web_app" "{svc_id}" {{
  name                = "${{var.project_name}}-{svc_id.replace('_', '-')}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  service_plan_id     = azurerm_service_plan.main.id
  https_only          = true

  virtual_network_subnet_id = azurerm_subnet.app.id

  site_config {{
    minimum_tls_version = "1.2"
    always_on           = true
  }}

  tags = {{
    Environment = var.environment
    Service     = "{svc_id}"
  }}
}}"""
            )

        blocks.append(
            """resource "azurerm_mssql_server" "main" {
  name                          = "${var.project_name}-sqlsrv"
  resource_group_name           = azurerm_resource_group.main.name
  location                      = azurerm_resource_group.main.location
  version                       = "12.0"
  administrator_login           = var.sql_admin_login
  administrator_login_password  = var.sql_admin_password
  minimum_tls_version           = "1.2"
  public_network_access_enabled = false

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}

resource "azurerm_mssql_database" "main" {
  name                        = "${replace(var.project_name, "-", "_")}_db"
  server_id                   = azurerm_mssql_server.main.id
  sku_name                    = "GP_Gen5_2"
  transparent_data_encryption_enabled = true

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}

resource "azurerm_redis_cache" "main" {
  name                          = "${var.project_name}-redis"
  location                      = azurerm_resource_group.main.location
  resource_group_name           = azurerm_resource_group.main.name
  capacity                      = 1
  family                        = "C"
  sku_name                      = "Standard"
  enable_non_ssl_port           = false
  minimum_tls_version           = "1.2"
  public_network_access_enabled = false

  tags = {
    Environment = var.environment
    Project     = var.project_name
  }
}

output "resource_group_name" {
  description = "Azure Resource Group name"
  value       = azurerm_resource_group.main.name
}

output "vnet_id" {
  description = "Azure Virtual Network ID"
  value       = azurerm_virtual_network.main.id
}

output "key_vault_uri" {
  description = "Azure Key Vault URI"
  value       = azurerm_key_vault.main.vault_uri
}

output "mssql_fqdn" {
  description = "Azure SQL Server FQDN"
  value       = azurerm_mssql_server.main.fully_qualified_domain_name
}"""
        )
        return "\n\n".join(blocks)

    def _generate_gcp_terraform(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        context: dict[str, Any] | None = None,
    ) -> str:
        """Generate production-grade GCP Terraform configuration (CMEK KMS encryption & private VPC)."""
        del requirements, context
        blocks: list[str] = [
            """terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
  required_version = ">= 1.0"
}

provider "google" {
  project = var.project_id
  region  = var.region
}

variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP deployment region"
  type        = string
  default     = "us-central1"
}

variable "environment" {
  description = "Deployment environment"
  type        = string
  default     = "production"
}

variable "project_name" {
  description = "Project name used for GCP resource naming"
  type        = string
  default     = "metis-project"
}

resource "google_compute_network" "main" {
  name                    = "${var.project_name}-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_subnetwork" "private" {
  name                     = "${var.project_name}-private-subnet"
  ip_cidr_range            = "10.20.0.0/20"
  region                   = var.region
  network                  = google_compute_network.main.id
  private_ip_google_access = true
}

resource "google_compute_firewall" "allow_internal_https" {
  name    = "${var.project_name}-allow-internal-https"
  network = google_compute_network.main.name

  allow {
    protocol = "tcp"
    ports    = ["443"]
  }

  source_ranges = ["10.20.0.0/20", "130.211.0.0/22", "35.191.0.0/16"]
}""",
            """resource "google_kms_key_ring" "main" {
  name     = "${var.project_name}-keyring"
  location = var.region
}

resource "google_kms_crypto_key" "db" {
  name            = "${var.project_name}-db-key"
  key_ring        = google_kms_key_ring.main.id
  rotation_period = "7776000s"
}

resource "google_secret_manager_secret" "app_secret" {
  secret_id = "${var.project_name}-app-secret"

  replication {
    auto {}
  }

  labels = {
    environment = var.environment
    project     = var.project_name
  }
}""",
        ]

        seen_services: set[str] = set()
        raw_services = architecture.services or [{"name": "core-api"}]
        cloud_run_refs: list[str] = []
        for idx, service in enumerate(raw_services):
            svc_dict = service if isinstance(service, dict) else {"name": getattr(service, "name", f"service-{idx}")}
            svc_id = _hcl_identifier(str(svc_dict.get("name", f"service-{idx}")), f"service-{idx}").replace("-", "_")
            if svc_id in seen_services:
                svc_id = f"{svc_id}_{idx}"
            seen_services.add(svc_id)
            cloud_run_refs.append(f"google_cloud_run_v2_service.{svc_id}.uri")
            blocks.append(
                f"""resource "google_cloud_run_v2_service" "{svc_id}" {{
  name     = "${{var.project_name}}-{svc_id.replace('_', '-')}"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {{
    containers {{
      image = "us-docker.pkg.dev/cloudrun/container/hello"
    }}
  }}

  labels = {{
    environment = var.environment
    service     = "{svc_id}"
  }}
}}"""
            )

        blocks.append(
            """resource "google_sql_database_instance" "main" {
  name                = "${var.project_name}-pg"
  database_version    = "POSTGRES_15"
  region              = var.region
  encryption_key_name = google_kms_crypto_key.db.id
  deletion_protection = false

  settings {
    tier = "db-custom-2-7680"

    ip_configuration {
      ipv4_enabled = false
      require_ssl  = true
    }

    backup_configuration {
      enabled = true
    }

    user_labels = {
      environment = var.environment
      project     = var.project_name
    }
  }
}

resource "google_redis_instance" "main" {
  name                    = "${var.project_name}-redis"
  tier                    = "STANDARD_HA"
  memory_size_gb          = 1
  region                  = var.region
  authorized_network      = google_compute_network.main.id
  transit_encryption_mode = "SERVER_AUTHENTICATION"

  labels = {
    environment = var.environment
    project     = var.project_name
  }
}

output "vpc_network_id" {
  description = "GCP VPC Network ID"
  value       = google_compute_network.main.id
}

output "cloud_sql_connection_name" {
  description = "Cloud SQL connection name"
  value       = google_sql_database_instance.main.connection_name
}

output "secret_manager_secret_id" {
  description = "Secret Manager secret ID"
  value       = google_secret_manager_secret.app_secret.id
}"""
        )
        return "\n\n".join(blocks)


# Singleton instance
generator = TerraformGenerator()
