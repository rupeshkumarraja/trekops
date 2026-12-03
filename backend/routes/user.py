import json
import os
from flask import Blueprint, request, jsonify, current_app, send_from_directory
from flask_jwt_extended import get_jwt_identity
from models.models import db, User, Trek, Booking
from routes import role_required
from tasks import export_user_bookings_csv

user_bp = Blueprint("user", __name__)


def clear_trek_cache():
    redis_client = current_app.config.get("REDIS_CLIENT")
    if redis_client:
        try:
            for key in redis_client.scan_iter("treks:*"):
                redis_client.delete(key)
        except Exception:
            pass


@user_bp.route("/treks", methods=["GET"])
@role_required(["user"])
def search_treks():
    q = request.args.get("q", "").strip().lower()
    difficulty = request.args.get("difficulty", "").strip()
    location = request.args.get("location", "").strip().lower()
    max_duration = request.args.get("duration", "").strip()

    cache_key = f"treks:{q}:{difficulty}:{location}:{max_duration}"
    redis_client = current_app.config.get("REDIS_CLIENT")

    if redis_client:
        try:
            cached = redis_client.get(cache_key)
            if cached:
                return jsonify({"source": "redis-cache", "treks": json.loads(cached)}), 200
        except Exception:
            pass

    query = Trek.query.filter(Trek.status.in_(["Open", "Approved"]))
    if q:
        query = query.filter((Trek.trek_name.ilike(f"%{q}%")) | (Trek.location.ilike(f"%{q}%")))
    if difficulty:
        query = query.filter(Trek.difficulty.ilike(difficulty))
    if location:
        query = query.filter(Trek.location.ilike(f"%{location}%"))
    if max_duration.isdigit():
        query = query.filter(Trek.duration <= int(max_duration))

    treks_data = [t.to_dict() for t in query.all()]

    if redis_client:
        try:
            redis_client.setex(cache_key, 120, json.dumps(treks_data))  # 120s cache expiry
        except Exception:
            pass

    return jsonify({"source": "database", "treks": treks_data}), 200


@user_bp.route("/bookings", methods=["GET", "POST"])
@role_required(["user"])
def user_bookings():
    user_id = int(get_jwt_identity())

    if request.method == "GET":
        bookings = Booking.query.filter_by(user_id=user_id).order_by(Booking.booking_date.desc()).all()
        return jsonify([b.to_dict() for b in bookings]), 200

    data = request.get_json() or {}
    trek_id = data.get("trek_id")
    if not trek_id:
        return jsonify({"error": "trek_id is required"}), 400

    trek = Trek.query.get_or_404(int(trek_id))

    # Validation 1: Only Open treks can be booked
    if trek.status != "Open":
        return jsonify({"error": "Booking allowed only when trek status is Open"}), 400

    # Validation 2: Prevent overbooking beyond available slots
    if trek.available_slots <= 0:
        return jsonify({"error": "No available slots left for this trek"}), 400

    # Validation 3: Prevent duplicate active bookings for same trek
    existing = Booking.query.filter_by(user_id=user_id, trek_id=trek.id, status="Booked").first()
    if existing:
        return jsonify({"error": "You have already booked this trek"}), 409

    booking = Booking(
        user_id=user_id,
        trek_id=trek.id,
        status="Booked",
        payment_status="Paid"
    )
    trek.available_slots -= 1

    db.session.add(booking)
    db.session.commit()
    clear_trek_cache()

    return jsonify({"message": "Trek booked successfully", "booking": booking.to_dict()}), 201


@user_bp.route("/bookings/<int:booking_id>/cancel", methods=["PATCH"])
@role_required(["user"])
def cancel_booking(booking_id):
    user_id = int(get_jwt_identity())
    booking = Booking.query.filter_by(id=booking_id, user_id=user_id).first_or_404()

    if booking.status != "Booked":
        return jsonify({"error": "Only active bookings can be cancelled"}), 400

    booking.status = "Cancelled"
    booking.trek.available_slots += 1
    db.session.commit()
    clear_trek_cache()

    return jsonify({"message": "Booking cancelled and slot restored", "booking": booking.to_dict()}), 200


@user_bp.route("/profile", methods=["GET", "PUT"])
@role_required(["user"])
def user_profile():
    user_id = int(get_jwt_identity())
    user = User.query.get_or_404(user_id)

    if request.method == "GET":
        return jsonify(user.to_dict()), 200

    data = request.get_json() or {}
    if data.get("name"):
        user.name = data["name"].strip()
    if "contact_details" in data:
        user.contact_details = data["contact_details"].strip()
    if data.get("password"):
        user.set_password(data["password"])

    db.session.commit()
    return jsonify({"message": "Profile updated", "user": user.to_dict()}), 200


@user_bp.route("/export-csv", methods=["POST"])
@role_required(["user"])
def trigger_csv_export():
    user_id = int(get_jwt_identity())
    task = export_user_bookings_csv.delay(user_id)
    return jsonify({
        "message": "CSV export batch job started",
        "task_id": task.id
    }), 202


@user_bp.route("/export-status/<task_id>", methods=["GET"])
@role_required(["user"])
def check_export_status(task_id):
    from celery_worker import celery
    res = celery.AsyncResult(task_id)
    if res.ready():
        return jsonify({"status": "COMPLETED", "result": res.result}), 200
    return jsonify({"status": "PENDING"}), 200


@user_bp.route("/downloads/<filename>", methods=["GET"])
@role_required(["user"])
def download_csv(filename):
    export_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "exports")
    return send_from_directory(export_dir, filename, as_attachment=True)