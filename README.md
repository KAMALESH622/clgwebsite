# SMART CAMPUS — College Management and Online Admission System

A full-stack, role-protected institutional management portal and online admission system built with React, Tailwind CSS, Recharts, Lucide React, and a relational 14-table database backend.

## Features

- **Mandatory Authentication Gate**: Opens strictly to the Login & Online Admission portal (`Admin`, `Faculty`, `Student` role-based redirects).
- **Registration & Approval Workflows**:
  - Student self-registration and approved-admission account activation.
  - Faculty registration with mandatory Administrator approval before dashboard access.
  - Forgot & Reset Password flow.
- **Online Admission System**:
  - Public application form (personal details, academic qualifications, document uploads).
  - Automatic unique Application Number generation (`ADM-2026-XXXX`).
  - Live application tracking by Application Number + Email.
  - Admin review workflow: Under Review, Waitlist, Approve, Reject with reason, secure document viewer, CSV export, and one-click Student Account provisioning.
- **Role-Based Dashboards**:
  - **Admin**: Overview metrics & 4 Recharts analytics charts, User Management, Student Management, Faculty Management, Admission Management, Department & Course Management, Attendance & Internal Marks Audit, Timetable, Announcements, Reports, and Audit Logs.
  - **Faculty**: Assigned subjects, enrolled student list, date-wise attendance marking/editing, internal marks entry, timetable, and announcements.
  - **Student**: Personal academic profile, subject-wise attendance with `<75%` threshold alerts, internal marks performance chart, weekly timetable, and notices.
- **Notifications**: Real-time unread notification center across Admin, Faculty, and Student portals.

## Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@smartcampus.edu` | `Admin@2026` |
| **Faculty** | `faculty1@smartcampus.edu` | `Faculty@2026` |
| **Student** | `student1@smartcampus.edu` | `Student@2026` |

> Demo accounts are also available via one-click autofill buttons on the Login screen.

## Running Locally (Live Express + Vite + SQLite Server)

```bash
npm install
npm run dev
```

The application serves on `http://localhost:3000` with automatic SQLite initialization (`./data/smart_campus.db`) and demonstration seeding (1 Admin, 5+1 Faculty, 30 Students, 4 Departments, 20 Admission Applications).

## Optional Python Flask + MySQL Deployment

1. Import the 14-table MySQL schema:
   ```bash
   mysql -u root -p < database/smart_campus_mysql.sql
   ```
2. Configure environment variables from `.env.example` (`MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `JWT_SECRET`).
3. Install Python dependencies and run the Flask server:
   ```bash
   pip install -r backend/requirements.txt
   python backend/app.py
   ```
