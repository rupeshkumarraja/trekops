import os
import redis
from flask import Flask, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import JWTManager

from models.models import db, User, Trek
from routes.auth import auth_bp
from routes.admin import admin_bp
from routes.staff import staff_bp
from routes.user import user_bp

FRONTEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend"))


def seed_database():
    # Create the single pre-existing Admin programmatically
    admin = User.query.filter_by(role="admin").first()
    if not admin:
        admin = User(
            name="System Admin",
            email="admin@trek.com",
            role="admin",
            contact_details="+91-9000000000",
            status="Active"
        )
        admin.set_password("admin123")
        db.session.add(admin)

    # Seed sample treks if database is fresh
    if Trek.query.count() == 0:
        sample_treks = [
            Trek(
                trek_name="Hampta Pass Expedition",
                location="Manali, Himachal Pradesh",
                difficulty="Moderate",
                duration=5,
                available_slots=15,
                status="Open",
                start_date="2026-12-15",
                end_date="2026-12-19",
                description="Crossover trek between Kullu and Lahaul valleys.",
                price=7500.0
            ),
            Trek(
                trek_name="Kedarkantha Winter Summit",
                location="Sankri, Uttarakhand",
                difficulty="Easy",
                duration=4,
                available_slots=20,
                status="Open",
                start_date="2026-12-22",
                end_date="2026-12-25",
                description="Classic snow summit trek ideal for beginners.",
                price=6200.0
            )
        ]
        db.session.add_all(sample_treks)

    db.session.commit()


def create_app():
    app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
    app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///trekking_v2.db"
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JWT_SECRET_KEY"] = "tma-v2-super-secret-jwt-key-2026"

    CORS(app)
    db.init_app(app)
    JWTManager(app)

    try:
        r = redis.Redis(host="localhost", port=6379, db=0, decode_responses=True)
        r.ping()
        app.config["REDIS_CLIENT"] = r
    except Exception:
        app.config["REDIS_CLIENT"] = None

    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")
    app.register_blueprint(staff_bp, url_prefix="/api/staff")
    app.register_blueprint(user_bp, url_prefix="/api/user")

    @app.route("/")
    def index():
        return send_from_directory(FRONTEND_DIR, "index.html")

    with app.app_context():
        db.create_all()
        seed_database()

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(host="0.0.0.0", port=5000, debug=True)