import os
from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


class Department(db.Model):
    __tablename__ = "departments"
    id = db.Column(db.Integer, primary_key=True)
    code = db.Column(db.String(20), unique=True, nullable=False)
    name = db.Column(db.String(150), unique=True, nullable=False)
    head_name = db.Column(db.String(120), nullable=False)
    building = db.Column(db.String(120), nullable=False)
    established_year = db.Column(db.Integer, nullable=False, default=2008)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class User(db.Model):
    __tablename__ = "users"
    id = db.Column(db.Integer, primary_key=True)
    full_name = db.Column(db.String(150), nullable=False)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(160), unique=True, nullable=False)
    phone = db.Column(db.String(30), nullable=False)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.Enum("admin", "faculty", "student"), nullable=False)
    department_id = db.Column(db.Integer, db.ForeignKey("departments.id"), nullable=True)
    status = db.Column(db.Enum("active", "pending", "inactive", "rejected"), default="active", nullable=False)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


class Faculty(db.Model):
    __tablename__ = "faculty"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    employee_id = db.Column(db.String(40), unique=True, nullable=False)
    department_id = db.Column(db.Integer, db.ForeignKey("departments.id"), nullable=False)
    designation = db.Column(db.String(100), nullable=False)
    approval_status = db.Column(db.Enum("pending", "approved", "rejected"), default="pending", nullable=False)


class Student(db.Model):
    __tablename__ = "students"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    registration_number = db.Column(db.String(50), unique=True, nullable=False)
    department_id = db.Column(db.Integer, db.ForeignKey("departments.id"), nullable=False)
    year_of_study = db.Column(db.Integer, nullable=False)
    semester = db.Column(db.Integer, nullable=False)
    section = db.Column(db.String(8), default="A", nullable=False)
    admission_date = db.Column(db.Date, nullable=False)


class AdmissionApplication(db.Model):
    __tablename__ = "admission_applications"
    id = db.Column(db.Integer, primary_key=True)
    application_number = db.Column(db.String(40), unique=True, nullable=False)
    full_name = db.Column(db.String(150), nullable=False)
    email = db.Column(db.String(160), nullable=False)
    mobile_number = db.Column(db.String(30), nullable=False)
    sslc_percentage = db.Column(db.Numeric(5, 2), nullable=False)
    hsc_percentage = db.Column(db.Numeric(5, 2), nullable=False)
    preferred_department_id = db.Column(db.Integer, db.ForeignKey("departments.id"), nullable=False)
    preferred_course = db.Column(db.String(160), nullable=False)
    status = db.Column(
        db.Enum("Submitted", "Under Review", "Approved", "Rejected", "Waitlisted"),
        default="Submitted",
        nullable=False,
    )
    admin_remarks = db.Column(db.Text, nullable=True)
    rejection_reason = db.Column(db.Text, nullable=True)
    generated_reg_no = db.Column(db.String(50), nullable=True)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))


def build_mysql_uri() -> str:
    host = os.environ.get("MYSQL_HOST", "localhost")
    port = os.environ.get("MYSQL_PORT", "3306")
    user = os.environ.get("MYSQL_USER", "smart_campus_user")
    password = os.environ.get("MYSQL_PASSWORD", "")
    database = os.environ.get("MYSQL_DATABASE", "smart_campus")
    return f"mysql+pymysql://{user}:{password}@{host}:{port}/{database}"
