# Hiking risk analyzer

The risk analyzer evaluates weather data for a hiking route and returns a risk score from 1 to 5.

- `1`: no significant hiking risk
- `2`: low risk
- `3`: moderate risk
- `4`: high risk
- `5`: very high risk

## Rating criteria

Each weather factor contributes a score between 1 and 5. The highest factor score is used as the point risk. If three or more hazardous factors apply at the same point, the score is increased by one, up to 5.

| Factor | Risk 2 | Risk 3 | Risk 4 | Risk 5 |
| --- | --- | --- | --- | --- |
| Temperature | `<= 5 C` or `>= 20 C` | `<= 0 C` or `>= 25 C` | `<= -5 C` or `>= 30 C` | `<= -15 C` or `>= 35 C` |
| Precipitation | `> 0 mm` | `>= 2 mm` | `>= 5 mm` | `>= 10 mm` |
| Precipitation probability | `>= 30%` | `>= 60%` | `>= 80%` | - |
| Wind speed | `>= 20 km/h` | `>= 30 km/h` | `>= 45 km/h` | `>= 60 km/h` |
| Wind gusts | `>= 35 km/h` | `>= 50 km/h` | `>= 70 km/h` | `>= 90 km/h` |

Weather codes also affect the rating:

- `95`, `96`, `99`: thunderstorms or lightning, risk 5
- `65`, `67`, `75`, `77`, `82`: heavy rain or snow, risk 4
- `56`, `57`, `66`, `71`, `73`, `81`: freezing or moderate snow/rain, risk 3

The route risk is the highest point risk. This ensures that one dangerous point is not hidden by safer points elsewhere on the route.

## Request

Send a `POST` request with `Content-Type: application/json` to `/`.
The request body must contain the complete response format of the weather function:

```json
{
  "count": 1,
  "units": {
    "temperature": "C",
    "precipitation": "mm",
    "precipitation_probability": "%",
    "wind_speed": "km/h"
  },
  "results": [
    {
      "lat": 46.95,
      "lon": 7.44,
      "time": "2026-11-09T10:00",
      "weather": {
        "temperature": 10,
        "precipitation": 0,
        "precipitation_probability": 0,
        "wind_speed": 5,
        "wind_gusts": 10,
        "weather_code": 0
      }
    }
  ]
}
```

`count` must match the number of entries in `results`. Each result requires numeric weather values, including `wind_gusts` and `weather_code`.

## Response

The route risk is the highest risk found at any route point. The response includes a summary and the detailed result for every point:

```json
{
  "count": 1,
  "risk": 1,
  "summary": {
    "risk_label": "No hiking risk",
    "text": "No hiking risk across 1 route point. 0 points have elevated risk. No significant weather hazards were identified.",
    "elevated_points": 0,
    "main_concerns": []
  },
  "units": {
    "temperature": "C",
    "precipitation": "mm",
    "precipitation_probability": "%",
    "wind_speed": "km/h"
  },
  "results": [
    {
      "lat": 46.95,
      "lon": 7.44,
      "time": "2026-11-09T10:00",
      "weather": {
        "temperature": 10,
        "precipitation": 0,
        "precipitation_probability": 0,
        "wind_speed": 5,
        "wind_gusts": 10,
        "weather_code": 0
      },
      "risk": 1,
      "reasons": []
    }
  ]
}
```

For hazardous weather, `reasons` lists the contributing conditions, for example `Thunderstorm or lightning` or `Dangerous wind`. The same concerns are summarized in `summary.main_concerns`.

## Empty route

An empty `results` array is valid:

```json
{
  "count": 0,
  "risk": 1,
  "summary": {
    "risk_label": "No risk",
    "text": "No route points were provided, so no weather-related hiking risk was identified.",
    "elevated_points": 0,
    "main_concerns": []
  },
  "results": []
}
```

## Errors

Invalid JSON, a mismatching `count`, missing weather fields, or invalid value ranges return HTTP `400`:

```json
{
  "error": "Request body must be valid JSON"
}
```

Requests using a method other than `POST` return HTTP `405` and an `Allow: POST` header.
