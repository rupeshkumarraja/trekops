from celery import Celery
from celery.schedules import crontab


def make_celery(app_name=__name__):
    celery = Celery(
        app_name,
        broker="redis://localhost:6379/0",
        backend="redis://localhost:6379/1",
        include=["tasks"]
    )
    celery.conf.update(
        timezone="Asia/Kolkata",
        enable_utc=False,
        beat_schedule={
            "daily-trek-reminders": {
                "task": "tasks.send_daily_reminders",
                "schedule": crontab(hour=8, minute=0),  # Daily at 8:00 AM
            },
            "monthly-admin-report": {
                "task": "tasks.generate_monthly_admin_report",
                "schedule": crontab(day_of_month=1, hour=7, minute=0),  # 1st day of every month
            },
        },
    )
    return celery


celery = make_celery()