param(
  [string]$MetricsApiKeySecret = 'metrics-api-key:latest'
)

$ErrorActionPreference = 'Stop'
$ProjectId = 'scad-p06'
$Region = 'europe-west6'
$Image = "${Region}-docker.pkg.dev/$ProjectId/scad/metrics:latest"
$MetricsContext = Join-Path $PSScriptRoot 'P06\metrics'

# The runtime account needs Firestore read access and access to the API key secret.
$MetricsRuntimeSa = "metrics@$ProjectId.iam.gserviceaccount.com"
$GatewayBackendSa = "api-gateway-backend@$ProjectId.iam.gserviceaccount.com"

docker build --platform linux/amd64 -t $Image $MetricsContext
if ($LASTEXITCODE -ne 0) { throw "Metrics image build failed with exit code $LASTEXITCODE." }

docker push $Image
if ($LASTEXITCODE -ne 0) { throw "Metrics image push failed with exit code $LASTEXITCODE." }

gcloud run deploy metrics `
  --image $Image `
  --region $Region --project $ProjectId `
  --service-account $MetricsRuntimeSa `
  --port 8081 `
  --no-allow-unauthenticated `
  --set-secrets "API_KEY=scad-p06-key:latest"
if ($LASTEXITCODE -ne 0) { throw "Metrics deployment failed with exit code $LASTEXITCODE." }

gcloud run services add-iam-policy-binding metrics `
  --region $Region --project $ProjectId `
  --member "serviceAccount:$GatewayBackendSa" `
  --role roles/run.invoker
if ($LASTEXITCODE -ne 0) { throw "Metrics invoker grant failed with exit code $LASTEXITCODE." }
