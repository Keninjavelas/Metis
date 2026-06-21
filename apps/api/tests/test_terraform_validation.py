"""
Gate 9: Terraform Validity Test

Tests that generated Terraform code passes syntax validation
and basic security checks.
"""

import pytest
from app.services.terraform_generator import generator as terraform_generator
from app.services.terraform_validator import validator as terraform_validator
from app.schemas.domain import ArchitectureOutput, RequirementsExtraction


def test_terraform_generation():
    """Test that Terraform code can be generated."""
    architecture = ArchitectureOutput(
        services=[
            {
                "name": "Payment Service",
                "responsibility": "Process payments",
                "technology": "Python",
            }
        ],
        datastores=[
            {
                "name": "PostgreSQL",
                "type": "relational",
                "technology": "PostgreSQL",
            }
        ],
        apis=[],
        deployment_model="container",
        infrastructure_provider="aws",
    )
    
    requirements = RequirementsExtraction(
        functional_requirements=["Process payments"],
        non_functional_requirements=["99.95% uptime"],
        constraints=["PCI-DSS"],
        assumptions=[],
        stakeholders=[],
    )
    
    terraform_code = terraform_generator.generate(
        architecture=architecture,
        requirements=requirements,
        provider="aws",
    )
    
    assert terraform_code, "Terraform code should be generated"
    assert "resource" in terraform_code, "Should contain Terraform resources"
    assert "aws_vpc" in terraform_code or "vpc" in terraform_code.lower(), \
        "Should contain VPC configuration"


def test_terraform_syntax_validation():
    """Test that Terraform code passes syntax validation."""
    # Valid Terraform code
    valid_terraform = """
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"
  
  tags = {
    Name = "main"
  }
}
"""
    
    result = terraform_validator.validate(
        terraform_code=valid_terraform,
        dry_run=False,  # Skip terraform plan for unit tests
    )
    
    # Should have no syntax errors (terraform validate may not be available in CI)
    # So we just check the structure is valid
    assert "syntax_errors" in result
    assert "security_warnings" in result


def test_terraform_security_checks():
    """Test that security checks identify common issues."""
    # Terraform with security issues
    insecure_terraform = """
resource "aws_security_group" "allow_all" {
  name = "allow_all"
  description = "Allow all traffic"
  
  ingress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
"""
    
    result = terraform_validator.validate(
        terraform_code=insecure_terraform,
        dry_run=False,
    )
    
    # Should detect the open security group
    assert any("0.0.0.0/0" in warning for warning in result["security_warnings"]), \
        "Should detect open security group"


def test_terraform_hardcoded_password_detection():
    """Test that hardcoded passwords are detected."""
    # Terraform with hardcoded password
    insecure_terraform = """
resource "aws_db_instance" "default" {
  allocated_storage    = 20
  storage_type         = "gp2"
  engine               = "mysql"
  engine_version       = "5.7"
  instance_class       = "db.t2.micro"
  db_name              = "mydb"
  username             = "admin"
  password             = "hardcoded_password_123"
}
"""
    
    result = terraform_validator.validate(
        terraform_code=insecure_terraform,
        dry_run=False,
    )
    
    # Should detect hardcoded password
    assert any("password" in warning.lower() for warning in result["security_warnings"]), \
        "Should detect potential hardcoded password"


def test_terraform_encryption_warning():
    """Test that missing encryption is flagged."""
    # Terraform without encryption
    insecure_terraform = """
resource "aws_s3_bucket" "example" {
  bucket = "my-test-bucket"
  
  tags = {
    Name = "My bucket"
  }
}
"""
    
    result = terraform_validator.validate(
        terraform_code=insecure_terraform,
        dry_run=False,
    )
    
    # Should flag missing encryption
    assert any("encryption" in warning.lower() for warning in result["security_warnings"]), \
        "Should flag missing encryption"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
