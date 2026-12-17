# Student Task Manager

A beginner-friendly full-stack web application where students can register, log in and manage their personal tasks.

> **Status:** This project is in the planning stage. All features listed in this README are **planned**, not yet completed.

## Features (Planned)

- User registration, login and logout
- Protected dashboard (login required)
- Add, view, edit and delete tasks
- Mark tasks as pending or completed
- Search and filter tasks
- Dashboard task summary (pending and completed counts)

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | SQLite with better-sqlite3 |
| Authentication | bcryptjs and express-session |
| Configuration | dotenv |
| CORS | cors |
| Tools | Antigravity, Git and GitHub |

## Folder Structure

```
student-task-manager/
├── public/
│   ├── index.html
│   ├── dashboard.html
│   ├── style.css
│   ├── auth.js
│   └── dashboard.js
├── db.js
├── server.js
├── .env
├── .env.example
├── .gitignore
├── README.md
├── package.json
└── package-lock.json
```

- `public/` – all frontend files (HTML, CSS and JavaScript).
- `db.js` – connects to the SQLite database and creates the tables.
- `server.js` – the Express server, session middleware and all API routes.

## Database Design

The SQLite database has two tables.

### users

| Column | Description |
| --- | --- |
| id | Primary key, unique user ID |
| name | Student's full name |
| email | Login email, must be unique |
| password_hash | Password hashed with bcryptjs (plain passwords are never stored) |

### tasks

| Column | Description |
| --- | --- |
| id | Primary key, unique task ID |
| user_id | Foreign key linking the task to its owner in `users` |
| title | Task title |
| description | Task details |
| status | `pending` or `completed` |
| created_at | Date and time the task was created |

### Relationship

- **One user has many tasks** (one-to-many relationship).
- Every task belongs to exactly one user through `tasks.user_id`.
- **Task ownership:** the logged-in session identifies the current user. Every task request is filtered by that user's ID, so a user can only access their own tasks.

## Application Workflow (Planned)

1. A new student opens the site and registers with a name, email and password.
2. The server checks that the email is not taken and hashes the password with bcryptjs before saving it to `users`.
3. The student logs in with email and password. The server compares the entered password with the stored hash.
4. On success, express-session stores the user's ID in the session.
5. The browser is redirected to the protected dashboard. Without a valid session, the dashboard redirects back to the login page.
6. On the dashboard, the student can add, view, edit, delete, search, filter and complete tasks. Every request only returns the logged-in user's tasks.
7. Logging out destroys the session and returns the student to the login page.

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/register` | Create a new user account |
| POST | `/api/login` | Check the credentials and create a session |
| POST | `/api/logout` | Destroy the session and log out |
| GET | `/api/me` | Return the currently logged-in user |
| GET | `/api/tasks` | Return all tasks of the logged-in user |
| POST | `/api/tasks` | Add a new task for the logged-in user |
| PUT | `/api/tasks/:id` | Update a task owned by the logged-in user |
| DELETE | `/api/tasks/:id` | Delete a task owned by the logged-in user |

All task endpoints require a valid session and only work with the logged-in user's tasks.

## Environment Variables

Settings are stored in `.env`. This file is listed in `.gitignore` and never uploaded to GitHub. `.env.example` shows the same variables without real values.

| Variable | Example | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port the Express server listens on |
| `SESSION_SECRET` | `my-secret-key` | Secret string used to sign the session cookie |

## Installation

```bash
npm init -y
npm install express cors better-sqlite3 bcryptjs express-session dotenv
```

## Running the Backend

```bash
node server.js
```

The backend then runs at `http://localhost:3000` (or the `PORT` value set in `.env`).

## Running the Frontend

The frontend is plain HTML, CSS and JavaScript inside `public/`. It runs with **Live Server** (for example, the Live Server extension in VS Code): right-click `index.html` and choose *Open with Live Server*.

Live Server picks a free local port, and **that port can be different on each computer**. Do not hardcode a universal frontend port. Instead, set the actual frontend origin – the address shown in the browser, for example `http://localhost:5500` – in the CORS configuration, and update it whenever the Live Server port changes.

## Basic Git and GitHub Workflow

```bash
git init                     # start a new Git repository
git add .                    # stage all changed files
git commit -m "clear message"  # save a snapshot
```

1. Create a new repository on GitHub.
2. Connect the local repository: `git remote add origin <repository-url>`
3. Push your work: `git push -u origin main`
4. Commit often, for example after each finished feature, and use meaningful commit messages.
5. Never commit `.env` or `node_modules/` – they are listed in `.gitignore`.

## Development Phases

1. **Setup** – create `package.json`, install dependencies, add `.env` and `.gitignore`.
2. **Database** – create the `users` and `tasks` tables in `db.js`.
3. **Authentication** – register, login, logout and session middleware.
4. **Task API** – CRUD endpoints with session-based ownership checks.
5. **Frontend** – `index.html` (login/register), `dashboard.html`, `style.css`, `auth.js`, `dashboard.js`.
6. **Extras** – search, filter, dashboard summary and error handling.
7. **Git** – version control and publishing to GitHub.

## Testing Checklist

- [ ] Server starts with `node server.js` without errors
- [ ] Registration creates a user and stores the password as a hash
- [ ] Registering with a duplicate email is rejected
- [ ] Login succeeds with correct credentials and fails with a wrong password
- [ ] Dashboard is inaccessible without a valid session
- [ ] `GET /api/me` returns the logged-in user
- [ ] A user can only see their own tasks (test with a second account)
- [ ] Adding a task shows it on the dashboard
- [ ] Editing a task saves the changes
- [ ] Deleting a task removes it
- [ ] Tasks can be toggled between pending and completed
- [ ] Search and filter return the correct tasks
- [ ] Dashboard summary shows correct pending/completed counts
- [ ] Logout destroys the session and returns to the login page
