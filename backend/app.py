import os
import secrets
from functools import wraps
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import JWTManager, create_access_token, get_jwt_identity, verify_jwt_in_request
from werkzeug.security import check_password_hash, generate_password_hash

from models import AdmissionApplication, Department, Faculty, Student, User, build_mysql_uri, db

load_dotenv()

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL") or build_mysql_uri()
app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
app.config["JWT_SECRET_KEY"] = os.environ.get("JWT_SECRET") or secrets.token_hex(32)

CORS(app, supports_credentials=True)
db.init_app(app)
jwt = JWTManager(app)


def role_required(*roles: str):
    def wrapper(fn):
        @wraps(fn)
        def decorator(*args, **kwargs):
            verify_jwt_in_request()
            user_id = int(get_jwt_identity())
            user = db.session.get(User, user_id)
            if not user or user.status != "active" or user.role not in roles:
                return jsonify({"error": "Insufficient permissions"}), 403
            return fn(*args, **kwargs)
        return decorator
    return wrapper


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "SMART CAMPUS Flask API"})


@app.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    identifier = str(data.get("identifier", "")).strip().lower()
    password = str(data.get("password", ""))
    user = User.query.filter((User.email == identifier) | (User.username == identifier)).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid credentials"}), 401
    if user.status != "active":
        return jsonify({"error": f"Account status is {user.status}"}), 403
    token = create_access_token(identity=str(user.id))
    return jsonify({
        "token": token,
        "user": {
            "id": user.id,
            "full_name": user.full_name,
            "email": user.email,
            "role": user.role,
            "status": user.status,
        },
    })


@app.get("/api/admin/users")
@role_required("admin")
def admin_users():
    users = User.query.order_by(User.created_at.desc()).all()
    return jsonify({
        "users": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "phone": u.phone,
                "role": u.role,
                "status": u.status,
            }
            for u in users
        ]
    })


@app.get("/api/admissions")
@role_required("admin")
def list_admissions():
    apps = AdmissionApplication.query.order_by(AdmissionApplication.created_at.desc()).all()
    return jsonify({
        "applications": [
            {
                "id": a.id,
                "application_number": a.application_number,
                "full_name": a.full_name,
                "email": a.email,
                "status": a.status,
                "generated_reg_no": a.generated_reg_no,
            }
            for a in apps
        ]
    })


@app.get("/api/public/departments")
def public_departments():
    depts = Department.query.order_by(Department.name.asc()).all()
    return jsonify({
        "departments": [{"id": d.id, "code": d.code, "name": d.name} for d in depts]
    })


if __name__ == "__main__":
    with app.app_context():
        db.create_all()
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
