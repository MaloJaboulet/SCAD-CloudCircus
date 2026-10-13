# P02 - Feedback Form

## 1. Submission and live demo

We made a feedback form that runs in the cloud. The frontend is a Cloudflare
Worker. It talks to Google Cloud Functions, and the answers are saved in a
Google Firestore database.

**Live demo:** [Feedback form](https://scad-02-frontend.martiel3.workers.dev/)

## 2. How the application works

The application is split into different cloud functions which are written in three different programming languages.
The application is split into five different cloud functions. This makes each part
easier to understand and change.

| Function       | Method | Language    | Description                                            |
|----------------|--------|-------------|--------------------------------------------------------|
| `getSchema`    | `GET`  | Java 25     |Sends the title and fields of the form to the frontend. |
| `addFeedback`  | `POST` | Java 25     |Checks and saves a new answer.                          |
| `listFeedback` | `GET`  | Java 25     |Shows the saved answers to an administrator.            |
| `analytics`    | `GET`  | Python 3.14 |Shows statistics about the answers.                     |
| `TODO`         | `GET`  | JavaScript  | add name and description of frontend function          |

```mermaid
architecture-beta
    group googleCloud(cloud)[Google Cloud]
    group cloudflare(cloud)[Cloudflare]

    service db(database)[Firestore] in googleCloud
    service analytics(server)[Analytics function] in googleCloud
    service submit(server)[Submission function] in googleCloud
    service schema(server)[Schema provider function] in googleCloud
    service list(server)[List function] in googleCloud

    service frontend(server)[Frontend function] in cloudflare

    service user(internet)[User]

    align column analytics list schema submit
    align row db frontend user

    db:R -- L:analytics
    db:R -- L:list
    db:R -- L:schema
    db:R -- L:submit

    frontend:L --> R:submit
    frontend:L --> R:list
    frontend:L --> R:analytics
    frontend:L --> R:schema

    user:L --> R:frontend
 ```
| Function       | Method        | What it does                                                                                                                                                 |
|----------------|---------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `getSchema`    | `GET`         | Sends the title and fields of the form to the frontend.                                                                                                      |
| `addFeedback`  | `POST`        | Checks and saves a new answer.                                                                                                                               |
| `listFeedback` | `GET`         | Shows the saved answers to an administrator.                                                                                                                 |
| `analytics`    | `GET`         | Shows statistics about the answers.                                                                                                                          |
| `fetch`        | `GET`, `POST` | Frontend entry function. Renders the form (`GET /`), forwards submissions (`POST /`) and serves the admin pages `/feedback` and `/analytics` behind a login. |

The Cloudflare Worker is the part that users see. Google Cloud Functions are
the backend, and Firestore is the database. We chose this cross-cloud setup
because Cloudflare is good for serving a fast frontend, while Google provides
the functions and Firestore that we need for storing data. Firestore was chosen
because it is a document database and doesnt have a fixed schema. This is ideal
for form data because it can change frequently.

The analytics page shows the average message length in characters, the average
rating, and the average number of words per feedback. It also shows how the
feedback is distributed by category and rating, as well as the total number of
feedbacks. The feedback frequency includes the absolute number and average of
feedbacks per day and the time span covered by the data.

## 3. Form and data flow

The form is created from a schema. This means that the backend describes the
fields, and the frontend creates the form from this description. The current
form has these required fields:

| Name       | Type      | Rule                                                         |
|------------|-----------|--------------------------------------------------------------|
| `name`     | Text      | Maximum 100 characters                                       |
| `feeling`  | Choice    | `Great`, `Good`, `Neutral`, `Could be better`, or `Not good` |
| `rating`   | Choice    | A number from `1` to `10`                                    |
| `question` | Text area | Maximum 2,000 characters                                     |

First, the frontend asks `getSchema` for the form description. When a user
submits the form, the frontend sends the answers as JSON to `addFeedback`.
The backend checks the answers.
If the answers are correct, the backend removes unnecessary spaces, adds the
current time, and saves everything in Firestore.

The backend sends different error codes for different problems. For example,
`400` means that the JSON is wrong, `422` means that an answer is not valid,
and `405` means that the wrong HTTP method was used.

`listFeedback` returns the newest 500 feedback entries. The administration
page uses these entries to show the saved feedback. The analytics function
uses the same data to calculate things such as the number of feedbacks, the
average rating, the average number of words, the most common choices, and the
number of feedbacks per day.

## 4. Security

The `listFeedback` and `analytics` functions are protected with a password. The schema provider The password is
sent in the `X-Password` header or the `X-API-Key` header respectively. These credentials are stored in environment variables of the Cloudflare worker.
The frontend does not get any Google or Firestore credentials. Only the backend is allowed to access the database.

The backend uses CORS to limit which frontend URL is allowed to call the functions.
The links to the `All Feedback` and `Analytics` pages are visible on the form, but the
pages themselves are protected by a login form. Only people who know the username and
password (admins) can open them. The Worker uses no session or cookie and sends these
pages with `Cache-Control: no-store`, so the credentials are asked for again on every
visit and are not stored in the browser. The login is only safe over HTTPS (given on
workers.dev). However, there is no protection against a brute-force attack, and there is
no logout. For a real deployment, we would need to add more security measures.

## 5. Deployment

### Frontend

The Worker is configured in `wrangler.jsonc` (`vars`: `SUBMIT_URL`, `ANALYTICS_URL`, `SCHEMA_URL`, `LIST_FEEDBACK_URL`,
plus
`assets.directory = ./public`), while the secrets `INTERNAL_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`,
`ANALYTICS_API_KEY` and `LIST_PASSWORD` are set in the Cloudflare dashboard, and for
local runs they go in `.dev.vars`, which is git-ignored.

The following commands can be used to deploy the frontend:

- For local testing, run `npm run dev` in the `Frontend/scad_P02_Frontend` folder.
- For deployment, run `npm run deploy` in the same folder.

## 6. Reliability

Our extra goal was to make the application more reliable. The frontend and
backend are on two different cloud providers. If the Google function has a problem, the Cloudflare Worker itself stays
available and shows an error page instead of crashing. The feedback is
saved in Firestore instead of being kept only in the memory of a function.

The functions are separate as well. For example, a problem with the analytics
function won't stop users from submitting feedback. The backend checks
the answers itself and uses its own timestamp, so users cannot bypass the
validation by changing the webpage.

The frontend worker catches all errors itself and shows a generic error page instead of
crashing: `"Could not store feedback"` if the backend rejects or loses a
submission, and `"Service temporarily unavailable"` for any other failure.
Details only go to the logs, so no internal information is shown to visitors.
Each page is handled independently, so a failing analytics call does not affect
the form or submissions.

The design with the separated functions also has disadvantages. It is more complicated to deploy, and
there are more network connections and cloud services to configure. The
application still depends on both Cloudflare and Google Cloud, so it is not
perfectly reliable.

## 7. Cost analysis and tests

For our small school project, we expect the application to stay inside the
free tier limit of Google Cloud and Cloudflare.

These are the monthly limits for Google Cloud Run free tier:
- CPU - First 180,000 vCPU-seconds free per month
- RAM - First 360,000 GiB-seconds free per month
- Requests - 2 million requests free per month

Source: https://cloud.google.com/run/pricing?hl=en

These are the limits of Cloudflare Workers Free Tier:
- 100,000 requests per day 
- No charge for duration 	
- 10 milliseconds of CPU time per invocation

Source: https://developers.cloudflare.com/workers/platform/pricing/

The expected cost is therefore zero.

In case the app exceeds the limits Google charges 0.40$ per Mio requests and Cloudflare charges 0.30$ per Mio requests.
The table below assumes 30 days per month, so the Cloudflare free tier is approximately
3 Mio requests per month. It only includes request charges and assumes that CPU,
RAM, and Firestore usage stays within its free tier.

| Requests per month | Billable Google requests | Google Cost | Billable Cloudflare requests | Cloudflare Cost | Total |
|--------------------|--------------------------|-------------|------------------------------|-----------------|-------|
| 1 Mio              | 0 Mio                    | $0.00       | 0 Mio                        | $0.00           | $0.00 |
| 10 Mio             | 8 Mio                    | $3.20       | 7 Mio                        | $2.10           | $5.30 |
| 100 Mio            | 98 Mio                   | $39.20      | 97 Mio                       | $29.10          | $68.30 |


## 8. Comparison with Google Forms and Microsoft Forms

Our application could replace Google Forms or Microsoft Forms for a small
feedback survey. We can choose how the form looks, where the data is stored,
and which statistics are displayed. Building it also helped us understand how
the frontend, backend, functions, and database work together.

It does not have as many features as the big form services. Google Forms and
Microsoft Forms already have user accounts, permissions, exports, dashboards,
spam protection, and backups. Our administration page currently only uses one
shared password, so we would need to improve the security for a bigger
project.

Because of this, our application is useful for a small private project and for
learning. For a large public survey, Google Forms or Microsoft Forms would
probably be easier and safer. The biggest advantage of our application is that
we can change it exactly to fit our own needs.

## 9. Files in this folder

### Backend

* `Backend/Scad_P02_Backend` contains the Java backend.
    * `src/main/java/.../function` contains the cloud function entry points.
    * `src/main/java/.../schema` contains the form schema and validation.
    * `src/main/java/.../repository` contains the Firestore code.
* `analytics` contains the Python feedback analysis function.

### Frontend

* `Frontend/scad_P02_Frontend` contains the Cloudflare Worker frontend.
* `src/index.js` contains the main code for the frontend.
* `src/apiClient.js` contains the code for calling the backend functions.
* `src/templates.js` contains the HTML templates for the form and administration pages.
* `public/style.css` contains the CSS for the frontend, served as a static asset.
* `wrangler.jsonc` contains the configuration for the Cloudflare Worker.
