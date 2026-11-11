# GPX R2 receiver

This short-running Node.js service checks whether a GPX object is likely to fit within the Cloudflare Workers Free limits before sending it to the GPX parser.

## Configuration

Set these variables in the container environment. Do not copy `.env` into the image.

| Variable | Default | Description |
| --- | ---: | --- |
| `BUCKET_ACCESS_KEY_ID` | required | R2 S3 access key ID |
| `BUCKET_SECRET_ACCESS_KEY` | required | R2 S3 secret access key |
| `BUCKET_ENDPOINT` | `https://eb037e13f6220751c377f901494cd028.r2.cloudflarestorage.com` | R2 S3 endpoint |
| `BUCKET_NAME` | `scad-p04` | R2 bucket name |

The variable names are the same as in the frontend, so on APPUiO both deployments can use the same `routesafe-bucket` secret.

The port, file-size limit, CPU limit, and parse-time estimate values are non-sensitive constants in `server.js`.

The default estimate is:

```text
estimated_parse_time_ms = 1 + file_size_mib * 2
```

The estimate is a configurable planning heuristic. It is not a measurement of Cloudflare CPU time, and network wait time is not CPU time.

## API

`GET /` returns a health and usage response.

`POST /check` accepts an R2 object key and an explicit switch:

```json
{
  "key": "routes/alps.gpx",
  "enabled": true
}
```

With `enabled: true`, the service performs an authenticated S3 `HeadObject` request to R2 and returns one boolean: `true` if the file is within both limits, otherwise `false`. It does not download the GPX contents because this endpoint only performs admission checking.

With `enabled: false`, the service returns `true` without contacting R2. This is the control mode for documenting the effectiveness and overhead of the receiver.

Example response:

```json
true
```

## Run

```sh
npm ci
npm start
```

With Docker, pass the token at runtime:

```sh
docker build -t scad-p04-receiver .
docker run --rm --env-file .env -p 8080:8080 scad-p04-receiver
```

With Compose, the same `.env` file is injected at runtime:

```sh
docker compose up --build
```

The Compose service publishes the receiver on `http://localhost:8080` and does not copy `.env` into the image.

Then call it with `POST http://localhost:8080/check` and the JSON body above.

## Test client

With the receiver running locally, pass the R2 object key as the first command-line argument. The optional second argument controls the receiver and defaults to `true`:

```sh
node testClient.js routes/alps.gpx
node testClient.js routes/alps.gpx false
```

The client prints the HTTP status and the service response. It exits with status `1` when the service returns an HTTP error or cannot be reached.