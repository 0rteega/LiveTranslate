"""Keep saved tuning separate from the settings used by the running model."""

from functools import wraps
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import RLock


class RuntimeSettings:
    def __init__(self, path: Path, defaults: dict, schema):
        self.path = path
        self.defaults = defaults
        self.schema = schema
        self.lock = RLock()
        self.active = self.read_saved()

    def read_saved(self):
        try:
            overrides = json.loads(self.path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            overrides = {}
        return self.schema.model_validate({**self.defaults, **overrides}).model_dump()

    def save(self, values):
        settings = self.schema.model_validate(values).model_dump()
        with self.lock:
            with NamedTemporaryFile(mode="w", encoding="utf-8", dir=self.path.parent, delete=False) as file:
                temp = Path(file.name)
                try:
                    json.dump(settings, file)
                    file.close()
                    temp.replace(self.path)
                finally:
                    temp.unlink(missing_ok=True)
        return self.describe()

    def describe(self):
        with self.lock:
            saved = self.read_saved()
            return {"active": self.active, "saved": saved, "pendingRestart": saved != self.active}

    def reload(self, reload_model):
        with self.lock:
            saved = self.read_saved()
            reload_model()
            self.active = saved
            return self.describe()


def synchronized(lock):
    def decorate(function):
        @wraps(function)
        def run(*args, **kwargs):
            with lock:
                return function(*args, **kwargs)
        return run
    return decorate
