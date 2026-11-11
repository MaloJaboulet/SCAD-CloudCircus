# Weather function usage

Link to the weather function: `https://scad-p04-weather.martiel3.workers.dev/`

## How to call the function

POST /
Content-Type: `application/json`

One entry per route point. "time" = local arrival time, "ele" is optional.
```
[{"lat": 46.95, "lon": 7.44, "ele": 540, "time": "2026-11-09T10:00"},
{"lat": 46.97, "lon": 7.46, "time": "2026-11-09T10:24"}]
```

## WHAT YOU GET BACK (200) -
The weather at the nearest full hour for each point in the request.
The response is a JSON object with the following structure:
```
{
"count": 2,
"units": { "temperature": "°C", "precipitation": "mm",
"precipitation_probability": "%", "wind_speed": "km/h" },
"results": [
{
"lat": 46.95, "lon": 7.44, "ele": 540, "time": "2026-11-09T10:00",
"weather": { "hour": "2026-11-09T10:00", "temperature": 8.2,
"precipitation": 0.4, "precipitation_probability": 60,
"wind_speed": 12.3, "wind_gusts": 30.1,
"weather_code": 61, "description": "Light rain" }
},
...
]
}
```

## ERRORS: `{ "error": "message" }`
- 400 invalid JSON
- 502 Open-Meteo failed, e.g. invalid points, time more than 15 days ahead or more than ~5000 points

An empty list `[]` returns `{"count": 0, "results": []}`.
