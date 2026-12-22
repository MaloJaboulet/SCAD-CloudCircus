FROM jolielang/jolie:1.13.4-alpine

ENV FIRESTORE_PROJECT_ID=scad-p06 \
    FIRESTORE_DATABASE_ID=scad-p06-db

WORKDIR /app
COPY main.ol firestore.ol ./

USER 10001:10001
RUN jolie --check main.ol

EXPOSE 8081
CMD ["jolie", "--responseTimeout", "10000", "main.ol"]
