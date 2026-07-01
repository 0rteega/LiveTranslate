import os
import shutil
import tempfile

from fastapi import UploadFile


def save_uploaded_file(audio: UploadFile) -> str:
    """
    Saves an uploaded audio file to a temporary location.

    Returns the temporary file path.
    """

    suffix = ".webm"

    if audio.filename and "." in audio.filename:
        suffix = "." + audio.filename.split(".")[-1]

    with tempfile.NamedTemporaryFile(
        delete=False,
        suffix=suffix,
    ) as temp_file:

        shutil.copyfileobj(audio.file, temp_file)

        return temp_file.name


def delete_temp_file(path: str):
    """
    Deletes a temporary file.
    """

    try:

        if os.path.exists(path):
            os.remove(path)

    except Exception as ex:

        print(f"Failed to delete temporary file: {ex}")