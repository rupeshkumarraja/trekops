# TrekOps - Trekking Management System

TrekOps is a web-based application for managing treks, users, staff, bookings, and trekking operations.

## Features

- **Admin:** Manage treks, staff, users, bookings, analytics, and CSV reports.
- **Staff:** Manage assigned treks and view participants.
- **User:** Search, book, cancel treks, manage profile, and export booking history.
- **Background Jobs:** CSV exports, reminders, and reports using Celery.
- **Caching:** Redis-based trek search caching.
- **Authentication:** JWT-based role authentication.

## Tech Stack

| Category | Technology |
|---|---|
| Frontend | JavaScript, Vue.js, HTML, CSS, Chart.js |
| Backend | Python, Flask, SQLAlchemy |
| Authentication | JWT |
| Database | SQLite |
| Background Jobs | Celery, Celery Beat |
| Cache | Redis |

## Project Structure

```text
trekops/
├── backend/
│   ├── app.py
│   ├── celery_worker.py
│   ├── tasks.py
│   ├── requirements.txt
│   ├── models/
│   │   ├── __init__.py
│   │   └── models.py
│   └── routes/
│       ├── __init__.py
│       ├── admin.py
│       ├── auth.py
│       ├── staff.py
│       └── user.py
│
├── frontend/
│   ├── index.html
│   └── src/
│       ├── App.js
│       └── components/
│           ├── AdminDashboard.js
│           ├── AuthComponent.js
│           ├── StaffDashboard.js
│           └── UserDashboard.js
│
└── .gitignore
```

## Run Locally

### 1. Clone the Repository

```bash
git clone https://github.com/rupeshkumarraja/trekops.git
cd trekops
```

### 2. Go to Backend

```bash
cd backend
```

### 3. Create Virtual Environment

**Windows:**

```bash
python -m venv venv
venv\Scripts\activate
```

**Mac/Linux:**

```bash
python3 -m venv venv
source venv/bin/activate
```

### 4. Install Dependencies

```bash
pip install -r requirements.txt
```

### 5. Start Redis

Make sure Redis is running on:

```text
localhost:6379
```

Using Docker:

```bash
docker run -d --name tma-redis -p 6379:6379 redis
```

### 6. Start Flask

```bash
python app.py
```

### 7. Start Celery Worker

Open a new terminal:

```bash
cd backend
venv\Scripts\activate
python -m celery -A celery_worker.celery worker --loglevel=info
```

### 8. Start Celery Beat

Open another terminal:

```bash
cd backend
venv\Scripts\activate
python -m celery -A celery_worker.celery beat --loglevel=info
```

### 9. Open the Application

Open your browser:

```text
http://127.0.0.1:5000
```

## Main Modules

### Admin

- Trek management
- Staff management
- User management
- Booking management
- Analytics
- Monthly CSV export

### Staff

- View assigned treks
- Manage trek activities
- View participants

### User

- Search and filter treks
- Book treks
- Cancel bookings
- View booking history
- Manage profile
- Export booking history

## Background Tasks

Celery handles:

- User CSV exports
- Monthly admin CSV exports
- Daily trek reminders
- Monthly admin reports

## Security

- JWT authentication
- Role-based authorization
- Password hashing
- Protected API routes

## Author

**Rupesh Kumar**

[GitHub](https://github.com/rupeshkumarraja)