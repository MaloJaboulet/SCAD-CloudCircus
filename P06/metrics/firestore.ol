from runtime import Runtime
from json_utils import JsonUtils
from string_utils import StringUtils

type Operation: string(enum(["ingest", "search", "count", "reconfigure"]))
type Mode: string(enum(["none", "conventional", "searchable", "computable"]))
type Event {
	operation: Operation
	mode: Mode
	algorithm: string
	rawBytes: long
	storedBytes: long
	durationMs: double
	decompressionRequired: bool
	peakTemporaryMemoryBytes: long
}

type EventList { events*: Event }
type TimestampCursor {
	before: bool
	values { _ { timestampValue: string } }
}
type TimeWindow {
	startAt?: TimestampCursor
	endAt?: TimestampCursor
}

service FirestoreMetrics {
	execution: sequential
	embed Runtime as Runtime
	embed JsonUtils as Json
	embed StringUtils as Strings

	outputPort Firestore {
		location: "socket://firestore.googleapis.com:443"
		protocol: https {
			format = "json"
			responseHeaders = "http"
			requestHeaders -> firestoreHeaders
			osc.runQuery.template -> queryPath
			osc.runQuery.method = "post"
			osc.runQuery.forceContentDecoding = "string"
		}
		requestResponse: runQuery(undefined)(undefined)
	}

	outputPort Metadata {
		location: "socket://metadata.google.internal:80"
		protocol: http {
			responseHeaders = "http"
			requestHeaders -> metadataHeaders
			osc.accessToken.template = "computeMetadata/v1/instance/service-accounts/default/token"
			osc.accessToken.method = "get"
		}
		requestResponse: accessToken(void)(undefined)
	}

	inputPort Store {
		location: "local"
		requestResponse: readEvents(TimeWindow)(EventList) throws FirestoreUnavailable
	}

	init {
		metadataHeaders.("Metadata-Flavor") = "Google"
		getenv@Runtime("FIRESTORE_PROJECT_ID")(projectId)
		getenv@Runtime("FIRESTORE_DATABASE_ID")(databaseId)
		getenv@Runtime("FIRESTORE_EMULATOR_HOST")(emulatorHost)
		getenv@Runtime("FIRESTORE_ACCESS_TOKEN")(localToken)
		if (projectId == "") { projectId = "scad-p06" }
		if (databaseId == "") { databaseId = "scad-p06-db" }
		queryPath = "v1/projects/" + projectId + "/databases/" + databaseId + "/documents:runQuery"
		if (emulatorHost != "") {
			Firestore.location = "socket://" + emulatorHost
			Firestore.protocol = "http"
		}
	}

	// Set the Firestore Authorization header using the configured token or the
	// Cloud Run service identity. Emulator requests need no token.
	define authorize {
		if (emulatorHost == "") {
			token = localToken
			if (token == "") {
				accessToken@Metadata()(credentials)
				if (credentials.http.statusCode != 200 || credentials.access_token == "") { throw(FirestoreUnavailable) }
				token = credentials.access_token
			}
			firestoreHeaders.Authorization = "Bearer " + token
		}
	}

	// Query Firestore using the timestamp window and decode the fields used for aggregation.
	// Keep document order and skip read-time or completion messages in the result stream.
	define load {
		authorize
		getJsonValue@Json(
			"{\"structuredQuery\":{\"from\":[{\"collectionId\":\"metrics\"}],\"orderBy\":[{\"field\":{\"fieldPath\":\"timestamp\"},\"direction\":\"ASCENDING\"}]}}"
			{strictEncoding = true}
		)(query)
		if (#window.startAt == 1) { query.structuredQuery.startAt << window.startAt }
		if (#window.endAt == 1) { query.structuredQuery.endAt << window.endAt }
		runQuery@Firestore(query)(body)
		if (body.http.statusCode != 200) { throw(FirestoreUnavailable) }
		trim@Strings(string(body))(json)
		startsWith@Strings(json {prefix = "["})(isArray)
		if (!isArray) { throw(FirestoreUnavailable) }
		getJsonValue@Json(json {strictEncoding = true})(rows)
		for (row in rows._) {
			if (is_defined(row.document.name)) {
				fields -> row.document.fields
				timing -> fields.execution.mapValue.fields
				if (!is_defined(fields.timestamp.timestampValue) || !is_defined(fields.rawBytes.integerValue) ||
					!is_defined(fields.storedBytes.integerValue) ||
					(!is_defined(timing.durationMs.integerValue) && !is_defined(timing.durationMs.doubleValue))) {
					throw(FirestoreUnavailable)
				}
				index = #result.events
				event -> result.events[index]
				event.operation = fields.operation.stringValue
				event.rawBytes = long(fields.rawBytes.integerValue)
				event.storedBytes = long(fields.storedBytes.integerValue)
				config -> fields.configuration.mapValue.fields
				event.mode = config.mode.stringValue
				event.algorithm = "none"
				if (event.mode == "conventional") {
					event.algorithm = config.conventional.mapValue.fields.algorithm.stringValue
				} else if (event.mode != "none") {
					event.algorithm = config.searchable.mapValue.fields.technique.stringValue
				}
				if (is_defined(timing.durationMs.integerValue)) {
					event.durationMs = double(timing.durationMs.integerValue)
				} else {
					event.durationMs = double(timing.durationMs.doubleValue)
				}
				event.decompressionRequired = timing.decompressionRequired.booleanValue
				event.peakTemporaryMemoryBytes = long(timing.peakTemporaryMemoryBytes.integerValue)
				if (event.algorithm == "" || event.rawBytes < 0 || event.storedBytes < 0 ||
					event.durationMs < 0 || event.peakTemporaryMemoryBytes < 0) {
					throw(FirestoreUnavailable)
				}
			} else if (!is_defined(row.readTime) && !row.done) {
				throw(FirestoreUnavailable)
			}
		}
		if (!(result instanceof EventList)) { throw(FirestoreUnavailable) }
	}

	main {
		[readEvents(window)(result) {
			scope(read) {
				install(default => throw(FirestoreUnavailable))
				load
			}
		}]
	}
}
