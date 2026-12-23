$ErrorActionPreference = 'Stop'
$ProjectId = 'scad-p06'
$GatewayRegion = 'europe-west1'
$ApiId = 'scad-p06-gateway'
$GatewayId = 'scad-p06-gateway'
$GatewayBackendSa = "api-gateway-backend@$ProjectId.iam.gserviceaccount.com"
$OpenApiSpec = Join-Path $PSScriptRoot 'P06\openapi.yaml'

if (-not (Test-Path -LiteralPath $OpenApiSpec -PathType Leaf)) {
  throw "OpenAPI specification not found: $OpenApiSpec"
}

$ConfigId = "p06-config-$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"

gcloud api-gateway api-configs create $ConfigId `
  --api $ApiId --project $ProjectId `
  --openapi-spec $OpenApiSpec `
  --backend-auth-service-account $GatewayBackendSa
if ($LASTEXITCODE -ne 0) {
  throw "API config creation failed with exit code $LASTEXITCODE."
}

gcloud api-gateway gateways update $GatewayId `
  --api $ApiId --api-config $ConfigId `
  --location $GatewayRegion --project $ProjectId
if ($LASTEXITCODE -ne 0) {
  throw "Gateway update failed with exit code $LASTEXITCODE."
}

Write-Host "Deployed API config '$ConfigId' to gateway '$GatewayId'."