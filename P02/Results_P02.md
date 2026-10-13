# P02 - Feedback Form

## 1. Submission and live demo

We made a feedback form that runs in the cloud. The frontend is a Cloudflare
Worker. It talks to Google Cloud Functions, and the answers are saved in a
Google Firestore database.

**Live demo:** [Feedback form](https://scad-02-frontend.martiel3.workers.dev/)

## 2. How the application works

The application is split into different cloud functions. This makes each part
easier to understand and change.

| Function       | Method | What it does                                            |
|----------------|--------|---------------------------------------------------------|
| `getSchema`    | `GET`  | Sends the title and fields of the form to the frontend. |
| `addFeedback`  | `POST` | Checks and saves a new answer.                          |
| `listFeedback` | `GET`  | Shows the saved answers to an administrator.            |
| `analytics`    | `GET`  | Shows statistics about the answers.                     |

The Cloudflare Worker is the part that users see. Google Cloud Functions are
the backend, and Firestore is the database. We chose this cross-cloud setup
because Cloudflare is good for serving a fast frontend, while Google provides
the functions and Firestore that we need for storing data.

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

The administration functions are protected with a password. The password is
sent in the `X-Password` header. The frontend does not get any Google or
Firestore credentials. Only the backend is allowed to access the database.

The backend also uses CORS settings. This means that we can decide which
frontend URL is allowed to call the functions. For a real deployment, the
password should be stored as a secret and not written into the source code.

## 5. Deployment

The following commands can be used to deploy the backend.

`TODO`

## 6. Reliability

Our extra goal was to make the application more reliable. The frontend and
backend are on two different cloud providers. If the Google function has a
problem, the Cloudflare frontend can still be loaded. Also, the feedback is
saved in Firestore instead of being kept only in the memory of a function.

The functions are separate as well. For example, a problem with the analytics
function should not stop users from submitting feedback. The backend checks
the answers itself and uses its own timestamp, so users cannot bypass the
validation by changing the webpage.

This design also has disadvantages. It is more complicated to deploy, and
there are more network connections and cloud services to configure. The
application still depends on both Cloudflare and Google Cloud, so it is not
perfectly reliable.

## 7. Cost analysis and tests

For our small school project, we expect the application to stay inside the
free tiers. The expected cost is therefore around zero, or below 5 dollars
per month if we go over a free limit.

| Service           | What could cost money                | Our expected use              |
|-------------------|--------------------------------------|-------------------------------|
| Cloudflare Worker | Requests and data transfer           | Small number of requests      |
| Cloud Functions   | Function calls and running time      | Three or four small functions |
| Firestore         | Saved data and database reads/writes | A few hundred small answers   |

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

* `Backend/Scad_P02_Backend` contains the Java backend.
* `src/main/java/.../function` contains the cloud function entry points.
* `src/main/java/.../schema` contains the form schema and validation.
* `src/main/java/.../repository` contains the Firestore code.

