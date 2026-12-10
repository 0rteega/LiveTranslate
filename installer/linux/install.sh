#!/usr/bin/env bash
set -Eeuo pipefail
export DEBIAN_FRONTEND=noninteractive
trap 'echo "Installation failed at line $LINENO. Fix the issue and run Install.cmd again." >&2' ERR
[[ $EUID -eq 0 ]] || { echo 'Installer must run as root inside its dedicated WSL distribution.' >&2; exit 1; }
[[ -f /etc/livetranslate-installer ]] || { echo 'Not a LiveTranslate installer distribution.' >&2; exit 1; }
source_dir=${1:?Missing installer source directory}
lan_ip=${2:-}
if [[ -n $lan_ip ]]; then
  python3 -c 'from ipaddress import IPv4Address; import sys; IPv4Address(sys.argv[1])' "$lan_ip"
fi
base=/opt/livetranslate
source_root=$base/source
[[ -f "$source_dir/app/package-lock.json" && -f "$source_dir/installer/linux/start.sh" ]] || { echo 'Installer source is incomplete.' >&2; exit 1; }
if ! nvidia-smi --query-gpu=compute_cap --format=csv,noheader | head -n 1 | grep -Eq '^12\.0([[:space:]]|$)'; then
  echo 'This installer requires the tested NVIDIA compute capability 12.0 configuration. Install a compatible Windows NVIDIA driver and verify GPU access in WSL.' >&2
  exit 1
fi
apt-get update
apt-get install -y ca-certificates curl xz-utils openssl python3.12 python3.12-venv python3-pip postgresql postgresql-client libsndfile1 ffmpeg build-essential
if [[ ! -x /usr/local/cuda-13.0/bin/nvcc ]]; then
  echo 'Installing the CUDA 13.0 toolkit (not the Linux NVIDIA driver)...'
  temp_dir=$(mktemp -d)
  curl -fsSL https://developer.download.nvidia.com/compute/cuda/repos/ubuntu2404/x86_64/cuda-keyring_1.1-1_all.deb -o "$temp_dir/cuda-keyring.deb"
  dpkg -i "$temp_dir/cuda-keyring.deb"
  rm -rf "$temp_dir"
  apt-get update
  apt-get install -y cuda-toolkit-13-0
fi
if ! id livetranslate >/dev/null 2>&1; then useradd --create-home --shell /bin/bash livetranslate; fi
mkdir -p "$source_root" "$base/node"
# Copy the clean packaged source without touching the application database or runtime data.
tar -C "$source_dir" \
  --exclude='app/.env' --exclude='app/.env.*' --exclude='app/node_modules' \
  --exclude='app/.next' --exclude='app/.build' --exclude='app/logs' --exclude='app/certificates' \
  --exclude='*/runtime-settings.json' --exclude='*/.venv' --exclude='*/__pycache__' --exclude='*/.git' \
  --exclude='ai-services/translation-hymt/models' --exclude='ai-services/omnivoice/generated' \
  --exclude='*.safetensors' --exclude='*.gguf' --exclude='*.ckpt' --exclude='*.onnx' \
  -cf - app ai-services/speech ai-services/translation-hymt ai-services/omnivoice ai-services/shared installer | tar -C "$source_root" -xf -
if [[ ! -x "$base/node/bin/node" ]]; then
  node_version=22.16.0
  node_file="node-v${node_version}-linux-x64.tar.gz"
  temp_dir=$(mktemp -d)
  curl -fsSL "https://nodejs.org/dist/v${node_version}/${node_file}" -o "$temp_dir/$node_file"
  curl -fsSL "https://nodejs.org/dist/v${node_version}/SHASUMS256.txt" -o "$temp_dir/SHASUMS256.txt"
  (cd "$temp_dir" && grep "  $node_file\$" SHASUMS256.txt | sha256sum -c -)
  tar -xzf "$temp_dir/$node_file" -C "$base/node" --strip-components=1
  rm -rf "$temp_dir"
fi
export PATH="$base/node/bin:/usr/local/cuda-13.0/bin:$PATH"
export CUDA_HOME=/usr/local/cuda-13.0
export LD_LIBRARY_PATH="/usr/local/cuda-13.0/lib64:${LD_LIBRARY_PATH:-}"
export TORCH_CUDA_ARCH_LIST=12.0 FLASHINFER_CUDA_ARCH_LIST=12.0f
chown -R livetranslate:livetranslate "$base"
# The lockfile includes development lint packages with conflicting ESLint peers.
runuser -u livetranslate -- bash -c 'cd "$1/app" && npm ci --legacy-peer-deps' _ "$source_root"
for service in speech translation-hymt omnivoice; do
  dir="$source_root/ai-services/$service"
  if [[ ! -x "$dir/.venv/bin/python" ]]; then runuser -u livetranslate -- python3.12 -m venv "$dir/.venv"; fi
  runuser -u livetranslate -- "$dir/.venv/bin/python" -m pip install --upgrade pip
  if [[ $service == speech ]]; then torch_version=2.13.0; else torch_version=2.11.0; fi
  runuser -u livetranslate -- "$dir/.venv/bin/python" -m pip install "torch==$torch_version" --index-url https://download.pytorch.org/whl/cu130
  if [[ $service == omnivoice ]]; then
    (cd "$dir" && runuser -u livetranslate -- .venv/bin/python -m pip install -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cu130 --extra-index-url https://flashinfer.ai/whl --extra-index-url https://flashinfer.ai/whl/cu130)
  else
    runuser -u livetranslate -- "$dir/.venv/bin/python" -m pip install -r "$dir/requirements.txt"
    if [[ $service == speech ]]; then
      runuser -u livetranslate -- "$dir/.venv/bin/python" -m pip install faster-whisper==1.2.1 ctranslate2==4.8.1
      # Keep the CUDA 12 libraries separate from PyTorch's CUDA 13 wheels.
      runuser -u livetranslate -- "$dir/.venv/bin/python" -m pip install \
        --upgrade --target "$dir/.venv/ctranslate2-cuda12" nvidia-cublas-cu12 'nvidia-cudnn-cu12==9.*'
    fi
  fi
done
# Verify each isolated environment can actually use the selected CUDA device.
for service in speech translation-hymt omnivoice; do
  runuser -u livetranslate -- "$source_root/ai-services/$service/.venv/bin/python" -c 'import torch; assert torch.cuda.is_available(), "CUDA is unavailable"; assert torch.cuda.get_device_capability(0) == (12, 0), "Expected CUDA compute capability 12.0"; assert torch.cuda.is_bf16_supported(), "GPU does not support BF16"; print("CUDA ready:", torch.cuda.get_device_name(0))'
done
runuser -u livetranslate -- "$source_root/ai-services/omnivoice/.venv/bin/python" -c 'import flashinfer; print("FlashInfer:", flashinfer.__version__)'
# Check the actual model cache as the service user before downloading.
if ! runuser -u livetranslate -- bash -c '
  cache=${HF_HUB_CACHE:-${HF_HOME:-${XDG_CACHE_HOME:-$HOME/.cache}/huggingface}/hub}
  mkdir -p "$cache" && probe=$(mktemp "$cache/.livetranslate-write-test.XXXXXX") && rm -- "$probe"
'; then
  echo 'The model cache is not writable. Check free space on the Windows drive holding the WSL disk and whether WSL mounted its filesystem read-only.' >&2
  exit 1
fi

# Provision all models while network access is available.
runuser -u livetranslate -- bash -c 'cd "$1/ai-services/translation-hymt" && .venv/bin/python download_model.py' _ "$source_root"
runuser -u livetranslate -- "$source_root/ai-services/speech/.venv/bin/python" -c 'from faster_whisper.utils import download_model; download_model("large-v3")'
runuser -u livetranslate -- "$source_root/ai-services/omnivoice/.venv/bin/python" - <<'PYTHON'
import hashlib
import json
import os
import re
from pathlib import Path

# Use the standard HTTPS transfer path after a cache integrity failure.
os.environ["HF_HUB_DISABLE_XET"] = "1"
from huggingface_hub import hf_hub_download, snapshot_download

OMNIVOICE_REVISION = "3fc979d1cd72492cd679c5ac2611e0d7ac047ba1"
OMNIVOICE_WEIGHTS = {
    "model.safetensors": "730839316de585f4c8298ec0e1712efc10fb19c6fa4e36eb741cb8d51ebcf6aa",
    "audio_tokenizer/model.safetensors": "fe7c5e8785e0a05833e1bfc3e002ec7f55af21e306b2e7154a448c1f54ccfb0d",
}


def validate_metadata(path):
    with path.open(encoding="utf-8") as file:
        data = json.load(file)
    if path.name in {"config.json", "tokenizer_config.json", "tokenizer.json"} and not isinstance(data, dict):
        raise ValueError(f"Expected a JSON object in {path}")


def provision_model(repo_id):
    known_weights = OMNIVOICE_WEIGHTS if repo_id == "k2-fsa/OmniVoice" else {}
    revision = OMNIVOICE_REVISION if known_weights else None
    snapshot = Path(snapshot_download(repo_id, revision=revision))
    # Check metadata throughout the snapshot, including the bundled tokenizer.
    metadata = set(snapshot.rglob("*.json"))
    metadata.add(snapshot / "config.json")
    for path in sorted(metadata):
        filename = path.relative_to(snapshot).as_posix()
        try:
            validate_metadata(path)
        except (OSError, ValueError):
            print(f"Refreshing invalid metadata for {repo_id}: {filename}", flush=True)
            hf_hub_download(
                repo_id, filename, revision=snapshot.name, force_download=True
            )
            validate_metadata(path)
    weight_files = {path.relative_to(snapshot).as_posix() for path in snapshot.rglob("*.safetensors")}
    for filename in sorted(weight_files | known_weights.keys()):
        weights = snapshot / filename
        expected = known_weights.get(filename, weights.resolve().name)
        if not re.fullmatch(r"[a-f0-9]{64}", expected):
            continue

        def digest(path):
            with path.open("rb") as file:
                return hashlib.file_digest(file, "sha256").hexdigest()

        actual = digest(weights) if weights.is_file() else "missing"
        if actual != expected:
            print(f"Refreshing damaged weights for {repo_id}: {filename} (found {actual})", flush=True)
            repaired = hf_hub_download(
                repo_id, filename, revision=snapshot.name, force_download=True
            )
            actual = digest(Path(repaired))
            if actual != expected:
                raise RuntimeError(
                    f"Checksum verification failed for {repo_id}: {filename}. "
                    f"Expected {expected}, downloaded {actual}."
                )
    return snapshot


model_path = provision_model("k2-fsa/OmniVoice")
# Match the tokenizer lookup in the bundled OmniVoice fork.
if not (model_path / "audio_tokenizer").is_dir():
    provision_model("eustlb/higgs-audio-v2-tokenizer")
PYTHON
service postgresql start
secrets="$base/install-secrets"
if [[ ! -f $secrets ]]; then
  if runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='livetranslate_app'" | grep -qx 1; then
    echo 'Existing database role found, but installer credentials are missing. Restore install-secrets from backup before continuing.' >&2
    exit 1
  fi
  umask 077
  { printf 'DB_PASSWORD=%s\n' "$(openssl rand -hex 24)"; printf 'AUTH_SECRET=%s\n' "$(openssl rand -hex 32)"; } > "$secrets"
fi
# Values are generated hex strings, so sourcing this installer-owned file is safe.
source "$secrets"
if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='livetranslate_app'" | grep -qx 1; then
  printf "CREATE ROLE livetranslate_app LOGIN PASSWORD '%s';\n" "$DB_PASSWORD" | runuser -u postgres -- psql -v ON_ERROR_STOP=1
fi
if ! runuser -u postgres -- psql -tAc "SELECT 1 FROM pg_database WHERE datname='livetranslate_app'" | grep -qx 1; then
  runuser -u postgres -- createdb -O livetranslate_app livetranslate_app
fi
# Use the port of the same PostgreSQL cluster that created the database.
db_port=$(runuser -u postgres -- psql -v ON_ERROR_STOP=1 -Atc 'SHOW port')
if ! PGPASSWORD="$DB_PASSWORD" psql -w -h 127.0.0.1 -p "$db_port" \
  -U livetranslate_app -d livetranslate_app -v ON_ERROR_STOP=1 -Atc 'SELECT 1' >/dev/null; then
  echo "PostgreSQL is available through its local socket, but the app login failed over TCP at 127.0.0.1:$db_port." >&2
  pg_lsclusters >&2
  exit 1
fi

app_env="$source_root/app/.env"
if [[ ! -f $app_env ]]; then
  umask 077
  cat > "$app_env" <<ENV
DATABASE_URL="postgresql://livetranslate_app:$DB_PASSWORD@127.0.0.1:$db_port/livetranslate_app?schema=public"
NEXTAUTH_URL="https://localhost:3000"
NEXTAUTH_SECRET="$AUTH_SECRET"
TRANSLATION_SERVICE_URL="http://127.0.0.1:8009"
NEXT_PUBLIC_TRANSLATION_SERVICE_URL="http://127.0.0.1:8009"
NEXT_PUBLIC_TRANSLATION_API="http://127.0.0.1:8009"
ENV
fi
if [[ -n $lan_ip ]]; then
  sed -i -E '/^[[:space:]]*(export[[:space:]]+)?(APP_URL|NEXTAUTH_URL)[[:space:]]*=/d' "$app_env"
  printf '\nAPP_URL="https://%s:3000"\nNEXTAUTH_URL="https://%s:3000"\n' "$lan_ip" "$lan_ip" >> "$app_env"
fi
certificate_names='DNS:localhost,IP:127.0.0.1'
certificate="$source_root/app/certificates/livetranslate-cert.pem"
refresh_certificate=false
if [[ -n $lan_ip ]]; then
  certificate_names+=",IP:$lan_ip"
  if [[ -f $certificate ]] && ! openssl x509 -in "$certificate" -noout -checkip "$lan_ip" | grep -Fxq "IP $lan_ip does match certificate"; then
    refresh_certificate=true
  fi
fi
mkdir -p "$source_root/app/certificates"
if [[ $refresh_certificate == true || ! -f "$source_root/app/certificates/livetranslate-key.pem" || ! -f "$source_root/app/certificates/livetranslate-cert.pem" ]]; then
  openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 825 \
    -keyout "$source_root/app/certificates/livetranslate-key.pem" \
    -out "$source_root/app/certificates/livetranslate-cert.pem" \
    -subj '/CN=localhost' -addext "subjectAltName=$certificate_names"
fi
chown -R livetranslate:livetranslate "$source_root/app/certificates"
chmod 600 "$source_root/app/certificates/livetranslate-key.pem"
# Repair the default URL written by an earlier installer attempt.
if [[ $db_port != 5432 ]]; then
  sed -i "s|^DATABASE_URL=\"postgresql://livetranslate_app:$DB_PASSWORD@127.0.0.1:5432/livetranslate_app?schema=public\"$|DATABASE_URL=\"postgresql://livetranslate_app:$DB_PASSWORD@127.0.0.1:$db_port/livetranslate_app?schema=public\"|" "$app_env"
fi
chown livetranslate:livetranslate "$app_env"
chmod 600 "$app_env"
runuser -u livetranslate -- bash -c 'cd "$1/app" && npx prisma generate && npx prisma migrate deploy' _ "$source_root"
if [[ -n $lan_ip ]]; then
  rm -f "$source_root/app/certificates/network-profile.json"
fi
printf '%s\n' 'Installation finished. Your database and configuration will be preserved on retry.'
