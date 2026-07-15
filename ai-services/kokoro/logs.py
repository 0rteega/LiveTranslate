from datetime import datetime

logs = []


def add(service, level, message):

    logs.append(
        {
            "id": str(len(logs) + 1),
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "service": service,
            "level": level,
            "message": message,
        }
    )


def get():
    return logs


def clear():

    logs.clear()

    add(
        "TTS",
        "INFO",
        "Log history cleared.",
    )