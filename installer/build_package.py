#!/usr/bin/env python3
"""Build a clean installer ZIP from the current source tree, without local data."""
from pathlib import Path
import sys
import os
import zipfile

ROOT = Path(__file__).resolve().parents[1]
INCLUDES = ["app", "ai-services/speech", "ai-services/translation-hymt", "ai-services/omnivoice", "ai-services/shared", "installer"]
EXCLUDED_DIRS = {".git", ".venv", "node_modules", ".next", ".build", "__pycache__", "generated", "logs", "benchmark-results", "benchmarks", "tests", "certificates", "dist", "build", ".cache", ".pytest_cache"}
EXCLUDED_SUFFIXES = {".pyc", ".pyo", ".safetensors", ".gguf", ".ckpt", ".onnx", ".pt", ".bin", ".log", ".tsbuildinfo"}

def allowed(path: Path) -> bool:
    parts = path.relative_to(ROOT).parts
    if path.name == 'runtime-settings.json':
        return False
    if parts[:3] == ('ai-services', 'translation-hymt', 'models'):
        return False
    if any(part in EXCLUDED_DIRS for part in parts):
        return False
    if any(part == '.env' or part.startswith('.env.') for part in parts):
        return False
    return path.suffix not in EXCLUDED_SUFFIXES

def main():
    destination = Path(sys.argv[1] if len(sys.argv) > 1 else 'dist/LiveTranslate-Windows.zip').resolve()
    destination.parent.mkdir(parents=True, exist_ok=True)
    files = []
    for item in INCLUDES:
        for directory, subdirs, names in os.walk(ROOT / item, followlinks=False):
            folder = Path(directory)
            subdirs[:] = [name for name in subdirs if name not in EXCLUDED_DIRS and allowed(folder / name) and not (folder / name).is_symlink()]
            files.extend(path for name in names if (path := folder / name).is_file() and not path.is_symlink() and allowed(path))
    files.sort()
    with zipfile.ZipFile(destination, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        archive.writestr('LiveTranslate/Install.cmd', '@echo off\r\ncall "%~dp0installer\\windows\\Install.cmd"\r\n')
        for path in files:
            archive_name = 'LiveTranslate/' + path.relative_to(ROOT).as_posix()
            if path.suffix == '.sh':
                # WSL runs these scripts even when a Windows checkout uses CRLF.
                entry = zipfile.ZipInfo.from_file(path, archive_name)
                archive.writestr(entry, path.read_bytes().replace(b'\r\n', b'\n'), compress_type=zipfile.ZIP_DEFLATED)
            else:
                archive.write(path, archive_name)
    print(f'Created {destination} ({len(files)} files)')

if __name__ == '__main__':
    main()
