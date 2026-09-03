"""
Terraform Generator

Generates executable Terraform code from architecture outputs instead of just documents.
This transforms Metis from a documentation generator to an infrastructure orchestrator.
"""

from typing import Any

from app.schemas.domain import ArchitectureOutput, RequirementsExtraction
from app.services.gitops_generator import GitOpsGenerator
from app.services.rollback_engine import RollbackEngine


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
        generator = self.provider_templates.get(provider, self._generate_aws_terraform)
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

        # Services
        for service in architecture.services:
            terraform_code.append(self._aws_service_block(service))

        # Datastores
        for datastore in architecture.datastores:
            terraform_code.append(self._aws_datastore_block(datastore))

        # Load balancer
        terraform_code.append(self._aws_load_balancer_block(architecture))

        # Auto-scaling
        terraform_code.append(self._aws_autoscaling_block(architecture))

        # Security groups
        terraform_code.append(self._aws_security_groups_block(architecture))

        # Outputs
        terraform_code.append(self._aws_outputs_block(architecture))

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

    def _aws_service_block(self, service: dict) -> str:
        service_name = service.get("name", "service").lower().replace(" ", "-")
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
    target_group_arn = aws_lb_target_group.{service_name}.arn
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

    def _aws_datastore_block(self, datastore: Any) -> str:
        if isinstance(datastore, dict):
            datastore_str = datastore.get("name", str(datastore))
        else:
            datastore_str = str(datastore)
        datastore_name = datastore_str.lower().replace(" ", "-")
        if "postgres" in datastore_str.lower() or "sql" in datastore_str.lower():
            return f"""# Datastore: {datastore_str}
resource "aws_rds_cluster" "{datastore_name}" {{
  engine                = "aurora-postgresql"
  engine_version        = "15.4"
  database_name         = "${{var.project_name}}_db"
  master_username      = "admin"
  master_password      = random_password.db_password.result
  db_instance_class    = "db.t3.medium"
  allocated_storage     = 20
  storage_encrypted     = true
  
  vpc_security_group_ids = [aws_security_group.database.id]
  db_subnet_group_name   = aws_db_subnet_group.main.name

  skip_final_snapshot = false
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
resource "aws_elasticache_cluster" "{datastore_name}" {{
  cluster_id           = "${{var.project_name}}-{datastore_name}"
  engine               = "redis"
  node_type            = "cache.t3.medium"
  num_cache_nodes      = 2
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

    def _aws_autoscaling_block(self, architecture: ArchitectureOutput) -> str:
        return """# Auto Scaling
resource "aws_appautoscaling_target" "main" {
  max_capacity       = 10
  min_capacity       = 2
  resource_id        = "service/${aws_ecs_cluster.main.name}/${aws_ecs_service.api.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  service_namespace  = "ecs"
}

resource "aws_appautoscaling_policy" "cpu" {
  name               = "${var.project_name}-cpu-autoscaling"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.main.resource_id
  scalable_dimension = aws_appautoscaling_target.main.scalable_dimension
  service_namespace  = aws_appautoscaling_target.main.service_namespace

  target_tracking_scaling_policy_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
    target_value       = 70.0
    scale_in_cooldown  = 300
    scale_out_cooldown = 60
  }
}"""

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

    def _aws_outputs_block(self, architecture: ArchitectureOutput) -> str:
        return """# Outputs
output "load_balancer_url" {
  description = "URL of the load balancer"
  value       = aws_lb.main.dns_name
}

output "vpc_id" {
  description = "ID of the VPC"
  value       = aws_vpc.main.id
}

output "database_endpoint" {
  description = "Endpoint of the database"
  value       = aws_rds_cluster.main.endpoint
}

output "ecs_cluster_id" {
  description = "ID of the ECS cluster"
  value       = aws_ecs_cluster.main.id
}"""

    def _generate_azure_terraform(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        context: dict[str, Any] | None = None,
    ) -> str:
        """Generate Azure Terraform configuration."""
        return """# Azure Terraform configuration
# This is a placeholder - implement Azure-specific resources
terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 3.0"
    }
  }
}

provider "azurerm" {
  features {}
}

# Add Azure-specific resources here
# - Resource Group
# - Virtual Network
# - Container Instances
# - Azure Database
# - Application Gateway
"""

    def _generate_gcp_terraform(
        self,
        architecture: ArchitectureOutput,
        requirements: RequirementsExtraction,
        context: dict[str, Any] | None = None,
    ) -> str:
        """Generate GCP Terraform configuration."""
        return """# GCP Terraform configuration
# This is a placeholder - implement GCP-specific resources
terraform {
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 4.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

# Add GCP-specific resources here
# - VPC Network
# - Cloud Run
# - Cloud SQL
# - Cloud Load Balancing
"""


# Singleton instance
generator = TerraformGenerator()
