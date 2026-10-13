package ch.zhaw.scad.repository;

import ch.zhaw.scad.dto.FeedbackDto;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QueryDocumentSnapshot;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;

/** Persists feedback in the Firestore collection "feedback". */
public class FeedbackRepository {

    static final String COLLECTION = "feedback";
    static final String FIELD_CREATED_AT = "createdAt";
    static final String FIELD_ANSWERS = "answers";

    private final Firestore db;

    public FeedbackRepository() {
        this(FirestoreProvider.get());
    }

    public FeedbackRepository(Firestore db) {
        this.db = db;
    }

    public FeedbackDto add(Map<String, String> answers) throws ExecutionException, InterruptedException {
        Timestamp now = Timestamp.now();
        Map<String, Object> doc = new HashMap<>();
        doc.put(FIELD_CREATED_AT, now);
        doc.put(FIELD_ANSWERS, answers);

        DocumentReference ref = db.collection(COLLECTION).document();
        ref.set(doc).get();
        return new FeedbackDto(ref.getId(), toIso(now), answers);
    }

    /** @return the newest {@code limit} entries, newest first */
    public List<FeedbackDto> list(int limit) throws ExecutionException, InterruptedException {
        List<QueryDocumentSnapshot> docs = db.collection(COLLECTION)
                .orderBy(FIELD_CREATED_AT, Query.Direction.DESCENDING)
                .limit(limit)
                .get()
                .get()
                .getDocuments();

        List<FeedbackDto> result = new ArrayList<>(docs.size());
        for (DocumentSnapshot d : docs) {
            result.add(toDto(d));
        }
        return result;
    }

    private static FeedbackDto toDto(DocumentSnapshot documentSnapshot) {
        return new FeedbackDto(
                documentSnapshot.getId(),
                toIso(documentSnapshot.getTimestamp(FIELD_CREATED_AT)),
                toAnswers(documentSnapshot.get(FIELD_ANSWERS)));
    }

    private static Map<String, String> toAnswers(Object rawAnswers) {
        Map<String, String> answers = new HashMap<>();

        if (rawAnswers instanceof Map<?, ?> map) {
            map.forEach((key, value) ->
                    answers.put(
                            String.valueOf(key),
                            value == null ? "" : String.valueOf(value)));
        }

        return answers;
    }

    private static String toIso(Timestamp ts) {
        if (ts == null) {
            return null;
        }

        return ts.toDate().toInstant().toString();
    }
}
