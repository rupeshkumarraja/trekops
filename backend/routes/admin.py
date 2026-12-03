import os

from flask import (
    Blueprint,
    request,
    jsonify,
    current_app,
    send_from_directory
)

from celery.result import AsyncResult
from celery_worker import celery

from models.models import db, User, Trek, Booking
from routes import role_required
from tasks import export_monthly_bookings_csv


admin_bp = Blueprint("admin", __name__)


def clear_trek_cache():
    redis_client = current_app.config.get("REDIS_CLIENT")

    if redis_client:
        try:
            for key in redis_client.scan_iter("treks:*"):
                redis_client.delete(key)
        except Exception:
            pass


@admin_bp.route("/stats", methods=["GET"])
@role_required(["admin"])
def get_stats():
    total_treks = Trek.query.count()
    total_users = User.query.filter_by(role="user").count()
    total_staff = User.query.filter_by(role="staff").count()
    total_bookings = Booking.query.count()

    treks = Trek.query.all()

    popular_treks = [
        {
            "trek_name": t.trek_name,
            "bookings": len(t.bookings)
        }
        for t in treks
    ]

    popular_treks.sort(
        key=lambda x: x["bookings"],
        reverse=True
    )

    return jsonify({
        "total_treks": total_treks,
        "total_users": total_users,
        "total_staff": total_staff,
        "total_bookings": total_bookings,
        "popular_treks": popular_treks[:5]
    }), 200


@admin_bp.route("/treks", methods=["GET", "POST"])
@role_required(["admin"])
def manage_treks():

    if request.method == "GET":
        q = request.args.get("q", "").strip()

        query = Trek.query

        if q:
            query = query.filter(
                (Trek.trek_name.ilike(f"%{q}%")) |
                (Trek.location.ilike(f"%{q}%"))
            )

        return jsonify([
            t.to_dict()
            for t in query.all()
        ]), 200

    data = request.get_json() or {}

    required = [
        "trek_name",
        "location",
        "difficulty",
        "duration",
        "available_slots",
        "start_date",
        "end_date"
    ]

    if any(not data.get(field) for field in required):
        return jsonify({
            "error": "All trek fields are required"
        }), 400

    trek = Trek(
        trek_name=data["trek_name"],
        location=data["location"],
        difficulty=data["difficulty"],
        duration=int(data["duration"]),
        available_slots=int(data["available_slots"]),
        assigned_staff_id=(
            int(data["assigned_staff_id"])
            if data.get("assigned_staff_id")
            else None
        ),
        status=data.get("status", "Open"),
        start_date=data["start_date"],
        end_date=data["end_date"],
        description=data.get("description", ""),
        price=float(data.get("price", 0))
    )

    db.session.add(trek)
    db.session.commit()

    clear_trek_cache()

    return jsonify({
        "message": "Trek created",
        "trek": trek.to_dict()
    }), 201


@admin_bp.route("/treks/<int:trek_id>", methods=["PUT", "DELETE"])
@role_required(["admin"])
def update_or_delete_trek(trek_id):

    trek = Trek.query.get_or_404(trek_id)

    if request.method == "DELETE":

        db.session.delete(trek)
        db.session.commit()

        clear_trek_cache()

        return jsonify({
            "message": "Trek deleted"
        }), 200

    data = request.get_json() or {}

    trek.trek_name = data.get(
        "trek_name",
        trek.trek_name
    )

    trek.location = data.get(
        "location",
        trek.location
    )

    trek.difficulty = data.get(
        "difficulty",
        trek.difficulty
    )

    trek.duration = int(
        data.get(
            "duration",
            trek.duration
        )
    )

    trek.available_slots = int(
        data.get(
            "available_slots",
            trek.available_slots
        )
    )

    if "assigned_staff_id" in data:
        trek.assigned_staff_id = (
            int(data["assigned_staff_id"])
            if data["assigned_staff_id"]
            else None
        )

    trek.status = data.get(
        "status",
        trek.status
    )

    trek.start_date = data.get(
        "start_date",
        trek.start_date
    )

    trek.end_date = data.get(
        "end_date",
        trek.end_date
    )

    trek.description = data.get(
        "description",
        trek.description
    )

    trek.price = float(
        data.get(
            "price",
            trek.price
        )
    )

    db.session.commit()

    clear_trek_cache()

    return jsonify({
        "message": "Trek updated",
        "trek": trek.to_dict()
    }), 200


@admin_bp.route("/staff", methods=["POST"])
@role_required(["admin"])
def add_staff():

    data = request.get_json() or {}

    name = data.get("name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")
    contact = data.get(
        "contact_details",
        ""
    ).strip()

    if not name or not email or not password:
        return jsonify({
            "error": "Name, email, and password are required"
        }), 400

    if User.query.filter_by(email=email).first():
        return jsonify({
            "error": "Email already exists"
        }), 409

    staff = User(
        name=name,
        email=email,
        role="staff",
        contact_details=contact,
        status="Active"
    )

    staff.set_password(password)

    db.session.add(staff)
    db.session.commit()

    return jsonify({
        "message": "Trek Staff added",
        "staff": staff.to_dict()
    }), 201


@admin_bp.route("/users", methods=["GET"])
@role_required(["admin"])
def list_users_and_staff():

    role = request.args.get(
        "role",
        ""
    ).strip()

    q = request.args.get(
        "q",
        ""
    ).strip()

    query = User.query.filter(
        User.role != "admin"
    )

    if role in ["user", "staff"]:
        query = query.filter_by(
            role=role
        )

    if q:
        query = query.filter(
            (User.name.ilike(f"%{q}%")) |
            (User.email.ilike(f"%{q}%"))
        )

    return jsonify([
        u.to_dict()
        for u in query.all()
    ]), 200


@admin_bp.route(
    "/users/<int:user_id>/status",
    methods=["PATCH"]
)
@role_required(["admin"])
def update_user_status(user_id):

    user = User.query.get_or_404(user_id)

    if user.role == "admin":
        return jsonify({
            "error": "Cannot modify admin status"
        }), 400

    data = request.get_json() or {}

    new_status = data.get("status")

    if new_status not in [
        "Active",
        "Deactivated",
        "Blacklisted"
    ]:
        return jsonify({
            "error": "Invalid status"
        }), 400

    user.status = new_status

    db.session.commit()

    return jsonify({
        "message": f"User status updated to {new_status}",
        "user": user.to_dict()
    }), 200


@admin_bp.route("/bookings", methods=["GET"])
@role_required(["admin"])
def view_all_bookings():

    bookings = Booking.query.order_by(
        Booking.booking_date.desc()
    ).all()

    return jsonify([
        b.to_dict()
        for b in bookings
    ]), 200


# ============================================================
# MONTHLY CSV EXPORT
# ============================================================

@admin_bp.route(
    "/export/monthly",
    methods=["POST"]
)
@role_required(["admin"])
def export_monthly():

    data = request.get_json() or {}

    month = data.get("month")

    if not month:
        return jsonify({
            "error": "Month is required"
        }), 400

    task = export_monthly_bookings_csv.delay(
        month
    )

    return jsonify({
        "task_id": task.id
    }), 202


@admin_bp.route(
    "/export/monthly/<task_id>",
    methods=["GET"]
)
@role_required(["admin"])
def export_monthly_status(task_id):

    task = AsyncResult(
        task_id,
        app=celery
    )

    if task.failed():
        return jsonify({
            "status": "failed"
        }), 200

    if not task.ready():
        return jsonify({
            "status": "pending"
        }), 200

    return jsonify({
        "status": "completed",
        "result": task.result
    }), 200


# ============================================================
# DOWNLOAD MONTHLY CSV
# ============================================================

@admin_bp.route(
    "/export/monthly/download/<filename>",
    methods=["GET"]
)
@role_required(["admin"])
def download_monthly_csv(filename):

    export_dir = os.path.join(
        os.path.dirname(os.path.dirname(__file__)),
        "exports"
    )

    return send_from_directory(
        export_dir,
        filename,
        as_attachment=True
    )