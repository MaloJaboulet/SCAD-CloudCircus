from runtime import Runtime
from json_utils import JsonUtils
from string_utils import StringUtils
from time import Time
from .firestore import FirestoreMetrics, Mode, Operation

constants {
	ADDRESS = "socket://0.0.0.0:8081",
	TIMESTAMP_FORMAT = "yyyy-MM-dd'T'HH:mm:ssXXX",
	DATE_TIME_SCHEMA = "{\"$schema\":\"http://json-schema.org/draft-07/schema#\",\"properties\":{\"timestamp\":{\"format\":\"date-time\"}}}"
}

type Dimension: string(enum(["none", "operation", "mode", "algorithm"]))

service Metrics {
	execution: sequential

	embed Runtime as Runtime
	embed JsonUtils as Json
	embed StringUtils as Strings
	embed Time as Time
	embed FirestoreMetrics as Store

	inputPort Http {
		location: ADDRESS
		protocol: http {
			format = "raw"
			contentType -> mediaType
			statusCode -> status
			headers.x_api_key = "apiKey"
			osc.serveMetrics.template = "/metrics"
			osc.serveMetrics.method = "get"
			default = "unknown"
		}
		requestResponse:
			serveMetrics(undefined)(string),
			unknown(undefined)(string)
	}

	init { getenv@Runtime("API_KEY")(secret) }

	// Serialize status, title, and detail as an HTTP problem response.
	define problem {
		mediaType = "application/problem+json"
		getJsonString@Json({status = status, title = title, detail = detail})(response)
	}

	// Parse stamp for comparing request bounds and build the matching Firestore cursor.
	// Keep the fraction separate from Time's whole-second result so both can be compared.
	define parseTimeBound {
		toUpperCase@Strings(stamp)(normalized)
		match@Strings(normalized {
			regex = "^([^.]+?)(?:[.]([0-9]{1,6})([0-9]*))?(Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$"
		})(parts)
		if (!parts) { throw(BadRequest, "expected an RFC 3339 date-time with time zone") }
		scope(parse) {
			install(InvalidTimestamp => throw(BadRequest, "invalid timestamp"))
			getTimestampFromString@Time((parts.group[1] + parts.group[4]) {format = TIMESTAMP_FORMAT})(instant)
		}
		instant.fraction = double("0." + parts.group[2] + parts.group[3])
		// Validate the calendar with JsonUtils because Time accepts rollover dates.
		getJsonString@Json({timestamp = parts.group[1] + "Z"})(json)
		validateJson@Json({json = json, schema = DATE_TIME_SCHEMA})(validation)
		if (#validation.validationMessage > 0) {
			throw(BadRequest, "expected an RFC 3339 date-time with time zone")
		}
		fraction = ""
		if (parts.group[2] != "") { fraction = "." + parts.group[2] }
		// Place a sub-microsecond bound after the preceding stored timestamp.
		match@Strings(parts.group[3] {regex = "[0-9]*[1-9][0-9]*"})(remainder)
		cursor.before = !remainder
		cursor.values._[0].timestampValue = parts.group[1] + fraction + parts.group[4]
	}

	// Validate filters and grouping, then build the Firestore window from the bounds.
	// Preserve the original from and to strings for the response.
	define validateQuery {
		if (#req.operation > 1 || (#req.operation == 1 && !(req.operation instanceof Operation))) {
			throw(BadRequest, "invalid operation")
		}
		if (#req.mode > 1 || (#req.mode == 1 && !(req.mode instanceof Mode))) {
			throw(BadRequest, "invalid mode")
		}
		if (#req.groupBy == 0) { req.groupBy = "none" }
		if (#req.groupBy != 1 || !(req.groupBy instanceof Dimension)) {
			throw(BadRequest, "invalid groupBy")
		}
		if (#req.from > 1 || #req.to > 1) { throw(BadRequest, "duplicate time bound") }
		if (#req.from == 1) {
			stamp = req.from
			parseTimeBound
			start << instant
			window.startAt << cursor
			result.from = stamp
		}
		if (#req.to == 1) {
			stamp = req.to
			parseTimeBound
			end << instant
			window.endAt << cursor
			result.to = stamp
		}
		if (is_defined(start) && is_defined(end) && (start > end || (start == end && start.fraction > end.fraction))) {
			throw(BadRequest, "from must not be later than to")
		}
	}

	// Find or create the bucket for the current event and update its counters and totals.
	// Keep each duration so the percentiles can be calculated after all samples arrive.
	define addSample {
		label = "none"
		if (req.groupBy != "none") { label = event.(req.groupBy) }
		if (!is_defined(indices.(label))) {
			indices.(label) = #buckets
			buckets[#buckets] << {
				label = label
				count = 0
				total = 0.0
				raw = 0L
				stored = 0L
				decompressions = 0L
				peak = 0L
			}
		}
		b -> buckets[indices.(label)]
		b.values[b.count] = event.durationMs
		b.count++
		b.total += event.durationMs
		b.raw += event.rawBytes
		b.stored += event.storedBytes
		if (event.decompressionRequired) { b.decompressions++ }
		if (event.peakTemporaryMemoryBytes > b.peak) { b.peak = event.peakTemporaryMemoryBytes }
	}

	// Sort the current bucket's durations in place for nearest-rank percentiles.
	// Bottom-up merge sort takes O(n log n), including for already sorted samples.
	define sortDurations {
		for (width = 1, width < bucket.count, width *= 2) {
			for (left = 0, left < bucket.count, left += 2 * width) {
				middle = left + width
				right = middle + width
				if (right > bucket.count) { right = bucket.count }
				i = left
				j = middle
				for (k = left, k < right, k++) {
					if (j >= right || (i < middle && bucket.values[i] <= bucket.values[j])) {
						merged[k] = bucket.values[i]
						i++
					} else {
						merged[k] = bucket.values[j]
						j++
					}
				}
			}
			for (k = 0, k < bucket.count, k++) { bucket.values[k] = merged[k] }
		}
	}

	// Read events in Firestore timestamp order, apply the operation and mode filters,
	// and serialize the aggregate groups in the order they first appear.
	define aggregate {
		// Strict encoding preserves [] and the _ vector preserves singleton arrays.
		getJsonValue@Json("{\"groups\":[]}" {strictEncoding = true})(result)
		validateQuery
		readEvents@Store(window)(log)
		for (event in log.events) {
			if ((!is_defined(req.operation) || event.operation == req.operation) &&
				(!is_defined(req.mode) || event.mode == req.mode)) {
				addSample
			}
		}
		for (bucket in buckets) {
			sortDurations
			n = bucket.count
			index = #result.groups._
			group -> result.groups._[index]
			group << {
				key << {}
				count = n
				durationMs << {
					avg = bucket.total / n
					p50 = bucket.values[(n - 1) / 2]
					p95 = bucket.values[(95 * n - 1) / 100]
					max = bucket.values[n - 1]
				}
				rawBytesProcessed = bucket.raw
				storedBytes = bucket.stored
				decompressionCount = bucket.decompressions
				peakTemporaryMemoryBytes = bucket.peak
			}
			if (req.groupBy != "none") { group.key.(req.groupBy) = bucket.label }
		}
		getJsonString@Json(result)(response)
		if (req.groupBy == "none" && #buckets > 0) {
			// Jolie encodes an empty object as null. OpenAPI requires an object.
			replaceFirst@Strings(response {regex = "\"key\":null", replacement = "\"key\":{}"})(response)
		}
		status = 200
	}

	// Authenticate the caller before querying Firestore and map request and store
	// faults to the HTTP status codes in the metrics contract.
	define handle {
		if (!is_defined(secret) || secret == "" || req.apiKey != secret) {
			status = 401
			title = "Unauthorized"
			detail = "missing or invalid API key"
			problem
		} else {
			scope(request) {
				install(BadRequest => {
					status = 400
					title = "Bad Request"
					detail = request.BadRequest
					problem
				}, FirestoreUnavailable => {
					status = 502
					title = "Bad Gateway"
					detail = "metric events could not be accessed in Firestore"
					problem
				})
				mediaType = "application/json"
				aggregate
			}
		}
	}

	main {
		[serveMetrics(req)(response) { handle }]
		[unknown(req)(response) {
			status = 404
			title = "Not Found"
			detail = "unknown endpoint"
			problem
		}]
	}
}
