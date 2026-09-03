from __future__ import annotations

from typing import Any

from app.services.cloud_scanner import AWSScanner, compute_state_delta, get_cloud_diff


class _FakePaginator:
    def __init__(self, pages: list[dict[str, Any]]):
        self._pages = pages

    def paginate(self):
        return list(self._pages)


class _FakeEC2Client:
    def __init__(self):
        self.requests: list[str] = []

    def get_paginator(self, operation_name: str):
        self.requests.append(operation_name)
        if operation_name == "describe_instances":
            return _FakePaginator(
                [
                    {
                        "Reservations": [
                            {
                                "Instances": [
                                    {
                                        "InstanceId": "i-001",
                                        "InstanceType": "t3.micro",
                                        "State": {"Name": "running"},
                                        "Placement": {"AvailabilityZone": "us-east-1a"},
                                        "VpcId": "vpc-001",
                                        "SubnetId": "subnet-001",
                                        "PrivateIpAddress": "10.0.0.15",
                                        "Tags": [{"Key": "Name", "Value": "api"}],
                                    }
                                ]
                            }
                        ]
                    }
                ]
            )
        if operation_name == "describe_vpcs":
            return _FakePaginator([
                {"Vpcs": [{"VpcId": "vpc-001", "State": "available", "CidrBlock": "10.0.0.0/16", "IsDefault": False}]}
            ])
        raise AssertionError(f"Unexpected paginator request: {operation_name}")

    def describe_instances(self):
        raise AssertionError("Paginator path should be used for EC2")

    def describe_vpcs(self):
        raise AssertionError("Paginator path should be used for VPCs")


class _FakeAWSCredentialsFactory:
    def __init__(self):
        self.client = _FakeEC2Client()

    def __call__(self, service_name: str, credentials: dict[str, Any]):
        assert credentials["aws_access_key_id"] == "test"
        assert service_name in {"ec2", "s3", "rds", "ec2"}
        return self.client


class _StaticScanner:
    def __init__(self, current_state: dict[str, Any]):
        self.current_state = current_state

    def scan(self, resource_types=None):
        return self.current_state


def test_compute_state_delta_detects_added_removed_modified_and_sanitizes_private_data():
    baseline = {
        "resources": {
            "ec2": {
                "i-001": {
                    "id": "i-001",
                    "name": "api",
                    "state": "running",
                    "instance_type": "t3.micro",
                    "details": {"PrivateIpAddress": "10.0.0.15", "InstanceType": "t3.micro"},
                }
            },
            "s3": {},
        }
    }
    current = {
        "resources": {
            "ec2": {
                "i-001": {
                    "id": "i-001",
                    "name": "api",
                    "state": "running",
                    "instance_type": "t3.small",
                    "details": {"PrivateIpAddress": "10.0.0.15", "InstanceType": "t3.small"},
                },
                "i-002": {
                    "id": "i-002",
                    "name": "worker",
                    "state": "running",
                    "instance_type": "t3.micro",
                    "details": {"PrivateIpAddress": "10.0.0.20", "InstanceType": "t3.micro"},
                },
            },
            "s3": {},
        }
    }

    diff = compute_state_delta(current, baseline)

    assert diff["added"]["ec2"][0]["id"] == "i-002"
    assert diff["removed"] == {}
    assert diff["modified"]["ec2"][0]["id"] == "i-001"
    assert diff["modified"]["ec2"][0]["changes"]["instance_type"]["before"] == "t3.micro"
    assert diff["modified"]["ec2"][0]["changes"]["instance_type"]["after"] == "t3.small"
    assert "PrivateIpAddress" not in str(diff)


def test_aws_scanner_uses_paginated_instances_and_removes_private_ip():
    factory = _FakeAWSCredentialsFactory()
    scanner = AWSScanner({"aws_access_key_id": "test"}, client_factory=factory)

    snapshot = scanner.scan(["ec2", "vpc"])

    assert snapshot["provider"] == "aws"
    assert snapshot["resource_counts"]["ec2"] == 1
    assert snapshot["resource_counts"]["vpc"] == 1
    ec2_state = next(iter(snapshot["resources"]["ec2"].values()))
    assert "PrivateIpAddress" not in ec2_state["details"]
    assert factory.client.requests.count("describe_instances") == 1
    assert factory.client.requests.count("describe_vpcs") == 1


def test_get_cloud_diff_can_use_injected_scanner_and_baseline_snapshot():
    current = {
        "resources": {
            "ec2": {
                "i-002": {"id": "i-002", "name": "worker", "state": "running", "details": {"InstanceId": "i-002"}},
            }
        }
    }
    baseline = {"resources": {"ec2": {}}}

    diff = get_cloud_diff(
        "aws",
        {"aws_access_key_id": "test"},
        scanner_factory=lambda provider, creds: _StaticScanner(current),
        baseline_snapshot=baseline,
    )

    assert diff["added"]["ec2"][0]["id"] == "i-002"
    assert diff["removed"] == {}
    assert diff["modified"] == {}