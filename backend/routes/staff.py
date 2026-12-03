from flask import Blueprint, request, jsonify, current_app
from flask_jwt_extended import get_jwt_identity
from models.models import db, Trek, Booking
from routes import role_required

staff_bp = Blueprint("staff", __name__)


def clear_trek_cache():
    redis_client = current_app.config.get("REDIS_CLIENT")
    if redis_client:
        try:
            for key in redis_client.scan_iter("treks:*"):
                redis_client.delete(key)
        except Exception:
            pass


@staff_bp.route("/treks", methods=["GET"])
@role_required(["staff"])
def get_assigned_treks():
    staff_id = int(get_jwt_identity())
    treks = Trek.query.filter_by(assigned_staff_id=staff_id).all()
    return jsonify([t.to_dict() for t in treks]), 200


@staff_bp.route("/treks/<int:trek_id>", methods=["PUT"])
@role_required(["staff"])
def update_assigned_trek(trek_id):
    staff_id = int(get_jwt_identity())
    trek = Trek.query.get_or_404(trek_id)

    if trek.assigned_staff_id != staff_id:
        return jsonify({"error": "Access denied: You are not assigned to this trek"}), 403

    data = request.get_json() or {}
    if "available_slots" in data:
        slots = int(data["available_slots"])
        if slots < 0:
            return jsonify({"error": "Slots cannot be negative"}), 400
        trek.available_slots = slots

    if "status" in data:
        if data["status"] not in ["Open", "Closed", "Started", "Completed"]:
            return jsonify({"error": "Invalid trek status"}), 400
        trek.status = data["status"]

        # Automatically mark active bookings as Completed when trek completes
        if data["status"] == "Completed":
            active_bookings = Booking.query.filter_by(trek_id=trek.id, status="Booked").all()
            for b in active_bookings:
                b.status = "Completed"

    db.session.commit()
    clear_trek_cache()
    return jsonify({"message": "Trek updated", "trek": trek.to_dict()}), 200


@staff_bp.route("/treks/<int:trek_id>/participants", methods=["GET"])
@role_required(["staff"])
def get_trek_participants(trek_id):
    staff_id = int(get_jwt_identity())
    trek = Trek.query.get_or_404(trek_id)

    if trek.assigned_staff_id != staff_id:
        return jsonify({"error": "Access denied: You are not assigned to this trek"}), 403

    bookings = Booking.query.filter_by(trek_id=trek.id).all()
    return jsonify([b.to_dict() for b in bookings]), 200