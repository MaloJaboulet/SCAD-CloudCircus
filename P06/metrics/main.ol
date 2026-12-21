from runtime import Runtime
from json_utils import JsonUtils
from string_utils import StringUtils
from time import Time

constants { ADDRESS = "socket://0.0.0.0:8081" }

type Operation: string(enum(["ingest", "search", "count", "reconfigure"]))
type Mode: string(enum(["none", "conventional", "searchable", "computable"]))
type Dimension: string(enum(["none", "operation", "mode", "algorithm"]))
type Bytes: int | long
type Duration: int | long | double
type Event {
	apiKey: string
	timestamp: string
	operation: Operation
	flavour: string(enum(["container", "wasm"]))
	configuration {
		mode: Mode
		conventional? {
			algorithm: string
			level: int
		}
		searchable? {
			technique: string(enum(["fm-index", "compressed-suffix-array", "other"]))
		}
	}
	rawBytes: Bytes
	storedBytes: Bytes
	execution {
		durationMs: Duration
		decompressionRequired: bool
		peakTemporaryMemoryBytes?: Bytes
		strategy?: string
	}
}

service Metrics {
	// One request at a time gives each aggregate a consistent view of the log.
	execution: sequential

	embed Runtime as Runtime
	embed JsonUtils as Json
	embed StringUtils as Strings
	embed Time as Time

	inputPort Http {
		location: ADDRESS
		protocol: http {
			format = "raw"
			contentType -> mediaType
			statusCode -> status
			headers.x_api_key = "apiKey"
			osc.aggregateMetrics.template = "/metrics"
			osc.aggregateMetrics.method = "get"
			osc.recordEvent.template = "/events"
			osc.recordEvent.method = "post"
			osc.getHealth.template = "/health"
			osc.getHealth.method = "get"
			default = "unknown"
		}
		requestResponse:
			aggregateMetrics(undefined)(string),
			recordEvent(undefined)(string),
			getHealth(undefined)(string),
			unknown(undefined)(string)
	}

	init { getenv@Runtime("API_KEY")(secret) }

	define problem {
		mediaType = "application/problem+json"
		getJsonString@Json({status = status, title = title, detail = detail})(response)
	}

	// Parse the zone with Time. Validate the calendar first because its parser
	// rolls invalid dates forward. Keep fractional seconds separate for comparisons.
	define parseTimestamp {
		match@Strings(stamp {
			regex = "^([0-9]{4})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])[Tt]((?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9])(?:[.]([0-9]+))?([Zz]|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])$"
		})(parts)
		if (!parts) { throw(BadRequest, "expected an RFC 3339 date-time with time zone") }
		year = int(parts.group[1])
		month = int(parts.group[2])
		day = int(parts.group[3])
		last = 31
		if (month == 2) {
			last = 28
			if (year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)) { last++ }
		} else if (month == 4 || month == 6 || month == 9 || month == 11) {
			last = 30
		}
		if (day > last) { throw(BadRequest, "invalid calendar date") }
		zone = parts.group[6]
		if (zone == "z") { zone = "Z" }
		date = parts.group[1] + "-" + parts.group[2] + "-" + parts.group[3] + "T" + parts.group[4] + zone
		scope(parse) {
			install(InvalidTimestamp => throw(BadRequest, "invalid timestamp"))
			getTimestampFromString@Time(date {format = "yyyy-MM-dd'T'HH:mm:ssXXX"})(instant)
		}
		instant.fraction = double("0." + parts.group[5])
	}

	define record {
		if (!(req instanceof Event) || req.rawBytes < 0 || req.storedBytes < 0 ||
			req.execution.durationMs < 0 || req.execution.peakTemporaryMemoryBytes < 0) {
			throw(BadRequest, "invalid metric event")
		}
		mode = req.configuration.mode
		if ((mode == "conventional") != (#req.configuration.conventional == 1) ||
			(mode == "searchable" || mode == "computable") != (#req.configuration.searchable == 1)) {
			throw(BadRequest, "configuration does not match mode")
		}
		algorithm = "none"
		if (mode == "conventional") {
			algorithm = req.configuration.conventional.algorithm
			level = req.configuration.conventional.level
			if (algorithm == "" || level < 0 || level > 22) { throw(BadRequest, "invalid conventional options") }
		} else if (mode != "none") {
			algorithm = req.configuration.searchable.technique
		}
		stamp = req.timestamp
		parseTimestamp
		global.events[#global.events] << {
			time << instant
			operation = req.operation
			mode = mode
			algorithm = algorithm
			duration = double(req.execution.durationMs)
			raw = long(req.rawBytes)
			stored = long(req.storedBytes)
			decompressed = req.execution.decompressionRequired
			peak = long(req.execution.peakTemporaryMemoryBytes)
		}
		status = 201
		response = "{\"recorded\":true}"
	}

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
			parseTimestamp
			start << instant
			result.from = stamp
		}
		if (#req.to == 1) {
			stamp = req.to
			parseTimestamp
			end << instant
			result.to = stamp
		}
		if (is_defined(start) && is_defined(end) && (start > end || (start == end && start.fraction > end.fraction))) {
			throw(BadRequest, "from must not be later than to")
		}
	}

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
		b.values[b.count] = event.duration
		b.count++
		b.total += event.duration
		b.raw += event.raw
		b.stored += event.stored
		if (event.decompressed) { b.decompressions++ }
		if (event.peak > b.peak) { b.peak = event.peak }
	}

	// Bottom-up merge sort keeps percentile computation O(n log n) even for
	// already sorted or identical durations. Only sort query-local samples.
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

	define aggregate {
		// Strict encoding preserves [] and the _ vector preserves singleton arrays.
		getJsonValue@Json("{\"groups\":[]}" {strictEncoding = true})(result)
		validateQuery
		for (event in global.events) {
			if ((!is_defined(req.operation) || event.operation == req.operation) &&
				(!is_defined(req.mode) || event.mode == req.mode) &&
				(!is_defined(start) || event.time > start || (event.time == start && event.time.fraction >= start.fraction)) &&
				(!is_defined(end) || event.time < end || (event.time == end && event.time.fraction < end.fraction))) {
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
				})
				mediaType = "application/json"
				if (writing) { record } else { aggregate }
			}
		}
	}

	main {
		[getHealth(req)(response) {
			status = 200
			mediaType = "application/json"
			response = "{\"status\":\"UP\"}"
		}]
		[recordEvent(req)(response) { writing = true; handle }]
		[aggregateMetrics(req)(response) { writing = false; handle }]
		[unknown(req)(response) {
			status = 404
			title = "Not Found"
			detail = "unknown endpoint"
			problem
		}]
	}
}
