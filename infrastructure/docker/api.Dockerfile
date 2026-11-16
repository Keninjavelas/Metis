FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

ARG TERRAFORM_VERSION=1.9.8
ARG TARGETARCH

COPY apps/api/requirements.txt /tmp/requirements.txt
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-client curl unzip ca-certificates \
    && ARCH="${TARGETARCH:-amd64}" \
    && curl -fsSL "https://releases.hashicorp.com/terraform/${TERRAFORM_VERSION}/terraform_${TERRAFORM_VERSION}_linux_${ARCH}.zip" -o /tmp/terraform.zip \
    && unzip -o /tmp/terraform.zip -d /usr/local/bin \
    && chmod +x /usr/local/bin/terraform \
    && rm -f /tmp/terraform.zip \
    && rm -rf /var/lib/apt/lists/*
# Optional build-only secret for networks that TLS-intercept package downloads.
# It is mounted for this step only and never written into an image layer.
RUN --mount=type=secret,id=corp_ca,required=false \
    if [ -f /run/secrets/corp_ca ]; then export PIP_CERT=/run/secrets/corp_ca; fi \
    && pip install --no-cache-dir -r /tmp/requirements.txt

COPY . /app

COPY infrastructure/docker/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

WORKDIR /app/apps/api

ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
