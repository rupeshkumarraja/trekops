import csv
import os
import smtplib
from email.mime.text import MIMEText
from datetime import datetime, timedelta

from celery_worker import celery


def send_email_notification(to_email, subject, html_body):
    print(
        f"\n[EMAIL DISPATCH] To: {to_email} | "
        f"Subject: {subject}\n{html_body}\n"
    )

    try:
        msg = MIMEText(html_body, "html")
        msg["Subject"] = subject
        msg["From"] = "noreply@trekkingapp.local"
        msg["To"] = to_email

        with smtplib.SMTP("localhost", 1025, timeout=2) as server:
            server.send_message(msg)

    except Exception:
        pass


# ============================================================
# DAILY TREK REMINDERS
# ============================================================

@celery.task(name="tasks.send_daily_reminders")
def send_daily_reminders():
    from app import create_app
    from models.models import Booking

    app = create_app()

    with app.app_context():

        active_bookings = Booking.query.filter_by(
            status="Booked"
        ).all()

        sent_count = 0

        for b in active_bookings:

            if (
                b.trek
                and b.trek.start_date >= datetime.now().strftime("%Y-%m-%d")
            ):
                body = f"""
                <h3>Upcoming Trek Reminder: {b.trek.trek_name}</h3>

                <p>Hello {b.trekker.name},</p>

                <p>
                    Your trek to <b>{b.trek.location}</b>
                    starts on <b>{b.trek.start_date}</b>.
                </p>

                <p>
                    Please carry valid ID, trekking shoes,
                    and hydration gear.
                </p>
                """

                send_email_notification(
                    b.trekker.email,
                    f"Trek Reminder: {b.trek.trek_name}",
                    body
                )

                sent_count += 1

        return f"Sent {sent_count} daily trek reminders."


# ============================================================
# MONTHLY ADMIN HTML REPORT
# ============================================================

@celery.task(name="tasks.generate_monthly_admin_report")
def generate_monthly_admin_report():
    from app import create_app
    from models.models import User, Trek, Booking

    app = create_app()

    with app.app_context():

        admin = User.query.filter_by(role="admin").first()

        total_treks = Trek.query.count()

        completed_treks = Trek.query.filter_by(
            status="Completed"
        ).count()

        total_participants = Booking.query.filter(
            Booking.status.in_(["Booked", "Completed"])
        ).count()

        treks = Trek.query.all()

        rows = "".join([
            f"""
            <tr>
                <td>{t.trek_name}</td>
                <td>{t.location}</td>
                <td>{t.status}</td>
                <td>{len(t.bookings)}</td>
            </tr>
            """
            for t in treks
        ])

        html_report = f"""
        <html>
        <body>

            <h2>
                Monthly Trekking Activity Report
                ({datetime.now().strftime('%B %Y')})
            </h2>

            <p>
                <b>Total Treks Listed:</b>
                {total_treks}
            </p>

            <p>
                <b>Completed Treks:</b>
                {completed_treks}
            </p>

            <p>
                <b>Total User Participations:</b>
                {total_participants}
            </p>

            <table border="1" cellpadding="6" cellspacing="0">

                <thead>
                    <tr>
                        <th>Trek Name</th>
                        <th>Location</th>
                        <th>Status</th>
                        <th>Total Bookings</th>
                    </tr>
                </thead>

                <tbody>
                    {rows}
                </tbody>

            </table>

        </body>
        </html>
        """

        if admin:
            send_email_notification(
                admin.email,
                "Monthly Trekking Activity Report",
                html_report
            )

        return "Monthly HTML report generated and sent to Admin."


# ============================================================
# USER BOOKING CSV EXPORT
# ============================================================

@celery.task(name="tasks.export_user_bookings_csv")
def export_user_bookings_csv(user_id):
    from app import create_app
    from models.models import Booking

    app = create_app()

    with app.app_context():

        export_dir = os.path.join(
            os.path.dirname(__file__),
            "exports"
        )

        os.makedirs(export_dir, exist_ok=True)

        filename = (
            f"trek_history_user_"
            f"{user_id}_"
            f"{int(datetime.now().timestamp())}.csv"
        )

        filepath = os.path.join(
            export_dir,
            filename
        )

        bookings = Booking.query.filter_by(
            user_id=user_id
        ).all()

        with open(
            filepath,
            mode="w",
            newline="",
            encoding="utf-8"
        ) as f:

            writer = csv.writer(f)

            writer.writerow([
                "User ID",
                "Trek Name",
                "Location",
                "Booking Status",
                "Start Date",
                "End Date",
                "Booking Date"
            ])

            for b in bookings:

                writer.writerow([
                    b.user_id,
                    b.trek.trek_name if b.trek else "",
                    b.trek.location if b.trek else "",
                    b.status,
                    b.trek.start_date if b.trek else "",
                    b.trek.end_date if b.trek else "",
                    (
                        b.booking_date.strftime("%Y-%m-%d")
                        if b.booking_date
                        else ""
                    )
                ])

        return {
            "filename": filename,
            "records": len(bookings)
        }


# ============================================================
# MONTHLY ADMIN BOOKINGS CSV EXPORT
# ============================================================

@celery.task(name="tasks.export_monthly_bookings_csv")
def export_monthly_bookings_csv(month):

    from app import create_app
    from models.models import Booking

    app = create_app()

    with app.app_context():

        # Validate month
        try:
            start_date = datetime.strptime(
                month,
                "%Y-%m"
            )

        except (ValueError, TypeError):
            raise ValueError(
                "Month must be in YYYY-MM format."
            )

        # Next month
        if start_date.month == 12:

            end_date = datetime(
                start_date.year + 1,
                1,
                1
            )

        else:

            end_date = datetime(
                start_date.year,
                start_date.month + 1,
                1
            )

        # Export folder
        export_dir = os.path.join(
            os.path.dirname(__file__),
            "exports"
        )

        os.makedirs(
            export_dir,
            exist_ok=True
        )

        # File name
        filename = f"monthly_bookings_{month}.csv"

        filepath = os.path.join(
            export_dir,
            filename
        )

        # Get bookings
        bookings = Booking.query.filter(
            Booking.booking_date >= start_date,
            Booking.booking_date < end_date
        ).all()

        # Create CSV
        with open(
            filepath,
            mode="w",
            newline="",
            encoding="utf-8"
        ) as f:

            writer = csv.writer(f)

            writer.writerow([
                "Booking ID",
                "User ID",
                "User Name",
                "User Email",
                "Trek Name",
                "Location",
                "Booking Status",
                "Start Date",
                "End Date",
                "Booking Date"
            ])

            for b in bookings:

                writer.writerow([
                    b.id,
                    b.user_id,

                    b.trekker.name
                    if b.trekker
                    else "",

                    b.trekker.email
                    if b.trekker
                    else "",

                    b.trek.trek_name
                    if b.trek
                    else "",

                    b.trek.location
                    if b.trek
                    else "",

                    b.status,

                    b.trek.start_date
                    if b.trek
                    else "",

                    b.trek.end_date
                    if b.trek
                    else "",

                    b.booking_date.strftime("%Y-%m-%d")
                    if b.booking_date
                    else ""
                ])

        return {
            "filename": filename,
            "records": len(bookings),
            "month": month
        }