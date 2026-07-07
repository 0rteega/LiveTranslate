from collections import deque
from datetime import datetime


class LogManager:

    def __init__(self):
        self.logs = deque(maxlen=1000)

    def add(self, level: str, message: str):

        self.logs.append({
            "id": str(len(self.logs) + 1),
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "service": "Translation",
            "level": level,
            "message": message,
        })

    def get(self):
        return list(self.logs)

    def clear(self):
        self.logs.clear()


logs = LogManager()