Link to the website: https://scad-p04-routesafe-frontend-scad-p04-team8.apps.exoscale-ch-gva-2-0.appuio.cloud/
## Updating the Frontend (after changes)

Whenever something in the frontend (`P04/frontend`) changes, the Docker image has to be rebuilt and pushed to Docker Hub.

1. **Start Docker Desktop** and switch to the frontend folder (from the repository root):
   ```powershell
   cd P04/frontend
   ```

2. **Rebuild the image:**
   ```powershell
   docker build -t routesafe-frontend .
   ```

3. **Optional: test locally**, then open http://localhost:8080 (stop with `Ctrl + C`):
   ```powershell
   docker run --rm -p 8080:8080 routesafe-frontend
   ```

4. **Tag the image for Docker Hub:**
   ```powershell
   docker tag routesafe-frontend martiel3/scad-p04-routesafe-frontend:latest
   ```

5. **Log in to Docker Hub** (only needed if you are not logged in yet):
   ```powershell
   docker login
   ```

6. **Push the image:**
   ```powershell
   docker push martiel3/scad-p04-routesafe-frontend:latest
   ```

The current image is then available at https://hub.docker.com/r/martiel3/scad-p04-routesafe-frontend

### Updating the deployment on APPUiO

APPUiO does not detect new images on Docker Hub automatically. After pushing a new image, the deployment has to be restarted so that it pulls the latest version.

1. Open the APPUiO web console for your zone (see https://portal.appuio.cloud/zones) and log in.
2. Click by the Exoscale on the **OpenShift Web Console** button to open the OpenShift web console.
3. Switch to the **Developer** perspective and select our project `scad-p04-team8` (top dropdown **Project**).
4. Go to **Topology** and click on the `routesafe-frontend` application.
5. In the top right, click **Actions** → **Restart rollout**.
6. Wait until the new pod is running (dark blue ring), then reload the website with `Ctrl + F5` to bypass the browser cache.

If the old version is still shown, re-import the image via the terminal (requires the `oc` CLI and `oc login`), then restart the rollout again:
```powershell
oc import-image routesafe-frontend --confirm
```
