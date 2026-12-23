$ErrorActionPreference = 'Stop'
$ProjectId = 'scad-p06'
$Region = 'europe-west6'
$GatewayRegion = 'europe-west1'
$GatewayId = 'scad-p06-gateway'
$RegistryHost = "${Region}-docker.pkg.dev"
$ImageRoot = "$RegistryHost/$ProjectId/scad"
$Image = "$ImageRoot/scad-p06-frontend:latest"
$FrontendRuntimeSa = "frontend-runtime@$ProjectId.iam.gserviceaccount.com"

$GatewayHost = (gcloud api-gateway gateways describe $GatewayId `
  --location $GatewayRegion --project $ProjectId --format='value(defaultHostname)').Trim()
if (-not $GatewayHost) {
  throw "Could not get the hostname for API Gateway '$GatewayId'."
}
$GatewayUrl = "https://$GatewayHost"

gcloud auth configure-docker $RegistryHost --quiet
docker build --platform linux/amd64 -f P06\frontend\Dockerfile -t $Image P06
docker push $Image

gcloud run deploy scad-p06-frontend `
  --image $Image `
  --region $Region --project $ProjectId `
  --service-account $FrontendRuntimeSa `
  --allow-unauthenticated --port 8080 `
  --set-env-vars "GATEWAY_URL=$GatewayUrl" `
  --set-secrets 'API_KEY=scad-p06-key:latest'
