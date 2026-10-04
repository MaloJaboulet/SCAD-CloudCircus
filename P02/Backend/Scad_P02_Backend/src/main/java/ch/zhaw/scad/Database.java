package ch.zhaw.scad;

import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.FirestoreOptions;

public class Database {
	public static final String COLLECTION = "feedback";
	private static Firestore db;

	/**
	 * Lazy singleton: reused across warm invocations (performance).
	 */
	static synchronized Firestore db() {
		if (db == null) {
			db = FirestoreOptions.getDefaultInstance().getService();
		}
		return db;
	}
}
