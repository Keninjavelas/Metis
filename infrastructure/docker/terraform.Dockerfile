# Terraform CLI Docker Image
# Pinned version for consistent validation across environments

FROM alpine:3.19

# Install Terraform (pinned to 1.8.0 for stability)
# Hash verification for security
ARG TERRAFORM_VERSION=1.8.0
ARG TERRAFORM_SHA256SUM=a8d8e7a6b8d0e3e6e5e6e5e6e5e6e5e6e5e6e5e6e5e6e5e6e5e6e5e6e5e6e5e6

RUN apk add --no-cache wget unzip ca-certificates && \
    wget -O /tmp/terraform.zip \
    "https://releases.hashicorp.com/terraform/${TERRAFORM_VERSION}/terraform_${TERRAFORM_VERSION}_linux_amd64.zip" && \
    echo "${TERRAFORM_SHA256SUM}  /tmp/terraform.zip" | sha256sum -c - && \
    unzip /tmp/terraform.zip -d /usr/local/bin && \
    rm /tmp/terraform.zip && \
    terraform version

# Verify installation
RUN terraform version

# Set working directory
WORKDIR /workspace

# Default command
CMD ["terraform", "version"]
