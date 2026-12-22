$ErrorActionPreference = 'Stop'
$ProjectId = 'scad-p06'
$Region = 'europe-west6'
$GatewayRegion = 'europe-west1'
$ApiId = 'scad-p06-gateway'
$GatewayId = 'scad-p06-gateway'
$RegistryHost = "${Region}-docker.pkg.dev"
$ImageRoot = "$RegistryHost/$ProjectId/scad"
$DockerRuntimeSa = "backend-docker-runtime@$ProjectId.iam.gserviceaccount.com"
$WasmRuntimeSa = "backend-wasm-runtime@$ProjectId.iam.gserviceaccount.com"
$GatewayBackendSa = "api-gateway-backend@$ProjectId.iam.gserviceaccount.com"

docker build --platform linux/amd64 -f P06\backend\Dockerfile.wasm -t "$ImageRoot/backend-wasm:latest" P06
docker build --platform linux/amd64 -f P06\backend\Dockerfile.node -t "$ImageRoot/backend-docker:latest" P06
docker push "$ImageRoot/backend-wasm:latest"
docker push "$ImageRoot/backend-docker:latest"

gcloud run deploy backend-docker `
  --image "$ImageRoot/backend-docker:latest" `
  --region $Region --project $ProjectId `
  --service-account $DockerRuntimeSa `
  --no-allow-unauthenticated

$DockerUrl = [string](gcloud run services describe backend-docker `
  --region $Region --project $ProjectId `
  --format='value(status.url)')
$DockerUrl = $DockerUrl.Trim()
if (-not $DockerUrl) {
  throw 'Could not retrieve the backend-docker Cloud Run URL.'
}

gcloud run deploy backend-wasm `
  --image "$ImageRoot/backend-wasm:latest" `
  --region $Region --project $ProjectId `
  --service-account $WasmRuntimeSa `
  --no-allow-unauthenticated `
  --set-env-vars "SPIN_VARIABLE_DOCKER_BACKEND_URL=$DockerUrl,SPIN_VARIABLE_DOCKER_AUTH=gcp"
