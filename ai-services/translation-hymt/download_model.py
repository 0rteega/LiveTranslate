"""Explicit, resumable provisioning; runtime never downloads model files."""
import argparse
import json
from pathlib import Path

import config


def main():
    from huggingface_hub import HfApi, snapshot_download
    parser = argparse.ArgumentParser()
    parser.add_argument("--revision", default="main", help="Prefer a commit SHA for reproducible installers")
    args = parser.parse_args()
    marker = config.MODEL_PATH / "provisioned.json"
    if marker.exists() and args.revision == "main":
        print(f"Already provisioned: {config.MODEL_PATH}; no download requested")
        return
    revision = HfApi().model_info(config.MODEL_ID, revision=args.revision).sha
    config.MODEL_PATH.mkdir(parents=True, exist_ok=True)
    snapshot_download(config.MODEL_ID, revision=revision, local_dir=config.MODEL_PATH,
                      allow_patterns=["*.json", "*.safetensors", "*.model", "*.txt", "*.jinja", "*.tiktoken", "README.md"])
    marker.write_text(json.dumps({"model": config.MODEL_ID, "revision": revision}, indent=2) + "\n")
    print(f"Provisioned {config.MODEL_ID}@{revision} at {config.MODEL_PATH}")


if __name__ == "__main__":
    main()
