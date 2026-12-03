from datetime import datetime
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash

db = SQLAlchemy()


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="user")  # admin, staff, user
    contact_details = db.Column(db.String(120), nullable=True)
    status = db.Column(db.String(20), nullable=False, default="Active")  # Active, Deactivated, Blacklisted
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Relationships
    assigned_treks = db.relationship("Trek", backref="assigned_staff", lazy=True)
    bookings = db.relationship("Booking", backref="trekker", lazy=True)

    def set_password(self, password):
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "contact_details": self.contact_details,
            "status": self.status,
            "assigned_treks": [t.trek_name for t in self.assigned_treks] if self.role == "staff" else []
        }


class Trek(db.Model):
    __tablename__ = "treks"

    id = db.Column(db.Integer, primary_key=True)
    trek_name = db.Column(db.String(150), nullable=False)
    location = db.Column(db.String(150), nullable=False)
    difficulty = db.Column(db.String(30), nullable=False)  # Easy, Moderate, Hard
    duration = db.Column(db.Integer, nullable=False)  # in days
    available_slots = db.Column(db.Integer, nullable=False)
    assigned_staff_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    status = db.Column(db.String(30), nullable=False, default="Open")  # Pending, Approved, Open, Closed, Completed
    start_date = db.Column(db.String(20), nullable=False)
    end_date = db.Column(db.String(20), nullable=False)
    description = db.Column(db.Text, nullable=True)
    price = db.Column(db.Float, default=0.0)

    bookings = db.relationship("Booking", backref="trek", lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "trek_name": self.trek_name,
            "location": self.location,
            "difficulty": self.difficulty,
            "duration": self.duration,
            "available_slots": self.available_slots,
            "assigned_staff_id": self.assigned_staff_id,
            "assigned_staff_name": self.assigned_staff.name if self.assigned_staff else "Unassigned",
            "status": self.status,
            "start_date": self.start_date,
            "end_date": self.end_date,
            "description": self.description or "",
            "price": self.price,
            "registered_count": Booking.query.filter_by(trek_id=self.id, status="Booked").count()
        }


class Booking(db.Model):
    __tablename__ = "bookings"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    trek_id = db.Column(db.Integer, db.ForeignKey("treks.id"), nullable=False)
    booking_date = db.Column(db.DateTime, default=datetime.utcnow)
    status = db.Column(db.String(30), nullable=False, default="Booked")  # Booked, Cancelled, Completed
    payment_status = db.Column(db.String(30), default="Paid")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "user_name": self.trekker.name if self.trekker else "",
            "user_email": self.trekker.email if self.trekker else "",
            "trek_id": self.trek_id,
            "trek_name": self.trek.trek_name if self.trek else "",
            "location": self.trek.location if self.trek else "",
            "start_date": self.trek.start_date if self.trek else "",
            "end_date": self.trek.end_date if self.trek else "",
            "trek_status": self.trek.status if self.trek else "",
            "booking_date": self.booking_date.strftime("%Y-%m-%d %H:%M"),
            "status": self.status,
            "payment_status": self.payment_status
        }