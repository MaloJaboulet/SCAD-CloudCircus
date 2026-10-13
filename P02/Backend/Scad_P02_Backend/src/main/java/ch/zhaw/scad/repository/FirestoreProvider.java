package ch.zhaw.scad.repository;

import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.FirestoreOptions;

public final class FirestoreProvider {

    private static Firestore instance;

    private FirestoreProvider() {
    }

    public static synchronized Firestore get() {
        if (instance == null) {
            instance = FirestoreOptions.getDefaultInstance().getService();
        }
        return instance;
    }
}
