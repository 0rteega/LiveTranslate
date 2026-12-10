#!/usr/bin/env python3
"""Stage the same clean payload as the ZIP and compile it with Inno Setup 7."""

import argparse
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--iscc", default="ISCC.exe", help="Path to the Inno Setup 7 compiler")
    args = parser.parse_args()
    wslpath = shutil.which("wslpath") if sys.platform == "linux" else None
    compiler_arg = args.iscc
    if wslpath and len(compiler_arg) > 2 and compiler_arg[1] == ":":
        compiler_arg = subprocess.check_output(
            [wslpath, "-u", compiler_arg], text=True
        ).strip()
    compiler = shutil.which(compiler_arg)
    if not compiler:
        parser.error("Inno Setup 7 compiler not found. Pass --iscc with the path to ISCC.exe.")

    def compiler_path(path):
        if wslpath:
            return subprocess.check_output([wslpath, "-w", str(path)], text=True).strip()
        return str(path)

    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="livetranslate-package-") as directory:
        stage = Path(directory)
        archive = stage / "payload.zip"
        subprocess.run(
            [sys.executable, str(ROOT / "installer/build_package.py"), str(archive)],
            check=True,
        )
        with ZipFile(archive) as package:
            package.extractall(stage)
        subprocess.run(
            [
                compiler,
                f"/DPayloadDir={compiler_path(stage / 'LiveTranslate')}",
                f"/O{compiler_path(output)}",
                compiler_path(ROOT / "installer/windows/LiveTranslate.iss"),
            ],
            check=True,
        )
    print(f"Created {output / 'LiveTranslate-Setup.exe'}")


if __name__ == "__main__":
    main()
