"""Business clock for scheduling and reporting."""

from datetime import datetime
from zoneinfo import ZoneInfo

APP_TIME_ZONE = ZoneInfo("Asia/Ho_Chi_Minh")


def now_vn() -> datetime:
    return datetime.now(APP_TIME_ZONE)
