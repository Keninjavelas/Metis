#!/usr/bin/env bash
# Build the Metis images, forwarding the host root CA as a build-only secret
# when the machine TLS-intercepts package downloads (antivirus SSL scanning or
# a corporate proxy). The CA is never committed, baked into an image layer, or
# used to disable certificate verification.
set -euo pipefail

# BuildKit is required for the optional corp_ca secret mount.
export DOCKER_BUILDKIT=1

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

ca_file="${CORP_CA_FILE:-}"
ca_src=""

if [ -z "$ca_file" ]; then
  case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*)
      ca_file="scratch/docker-build/host-root-ca.pem"
      mkdir -p "$(dirname "$ca_file")"
      ca_win="$(cygpath -w "$ROOT_DIR/$ca_file")"
      if CA_PEM="$ca_win" powershell -NoProfile -Command '
$ErrorActionPreference = "Stop"
$pems = New-Object System.Collections.Generic.List[string]
$seen = @{}
foreach ($url in @("https://pypi.org/simple/", "https://registry.npmjs.org/")) {
  try {
    $request = [Net.HttpWebRequest]::Create($url)
    $request.Timeout = 15000
    $response = $request.GetResponse()
    $response.Close()
    $leaf = New-Object Security.Cryptography.X509Certificates.X509Certificate2 $request.ServicePoint.Certificate
    if (-not $leaf) { continue }
    $chain = New-Object Security.Cryptography.X509Certificates.X509Chain
    $null = $chain.Build($leaf)
    $root = $chain.ChainElements[$chain.ChainElements.Count - 1].Certificate
    if ($seen.ContainsKey($root.Thumbprint)) { continue }
    $seen[$root.Thumbprint] = $true
    $body = [Convert]::ToBase64String($root.RawData, "InsertLineBreaks")
    $pems.Add("-----BEGIN CERTIFICATE-----`n$body`n-----END CERTIFICATE-----")
  } catch {
    Write-Output ("[build] warning: could not inspect " + $url + ": " + $_.Exception.Message)
  }
}
if ($pems.Count -eq 0) { exit 1 }
[IO.File]::WriteAllText($env:CA_PEM, ($pems -join "`n") + "`n", [Text.Encoding]::ASCII)
'; then
        ca_src="$ca_file"
      else
        echo "[build] No host root CA exported; using the images' public CA bundle." >&2
        ca_file=""
      fi
      ;;
  esac
fi

if [ -n "$ca_file" ] && [ -z "$ca_src" ]; then
  if [ ! -f "$ca_file" ]; then
    echo "[build] CORP_CA_FILE not found: $ca_file" >&2
    exit 1
  fi
  case "$(uname -s)" in
    MINGW*|MSYS*|CYGWIN*) ca_src="$(cygpath -m "$ca_file")" ;;
    *) ca_src="$ca_file" ;;
  esac
fi

secret_args=()
if [ -n "$ca_src" ]; then
  echo "[build] Forwarding the host root CA as a build-only secret."
  secret_args=(--secret "id=corp_ca,src=$ca_src")
else
  echo "[build] Building with the default public CA bundle."
fi

echo "[build] Building metis-api:local"
docker build "${secret_args[@]}" -f infrastructure/docker/api.Dockerfile -t metis-api:local .

echo "[build] Building metis-web:local"
docker build "${secret_args[@]}" -f infrastructure/docker/web.Dockerfile -t metis-web:local .

echo "[build] Done. Start the stack with: docker compose up -d"
