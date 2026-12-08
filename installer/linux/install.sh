#!/usr/bin/env bash
set -Eeuo pipefail
export DEBIAN_FRONTEND=noninteractive
trap 'echo "Installation failed at line $LINENO. Fix the issue and run Install.cmd again." >&2' ERR
[[ $EUID -eq 0 ]] || { echo 'Installer must run as root inside its dedicated WSL distribution.' >&2; exit 1; }
[[ -f /etc/livetranslate-installer ]] || { echo 'Not a LiveTranslate installer distribution.' >&2; exit 1; }
source_dir=${1:?Missing installer source directory}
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
  --exclude='*/.venv' --exclude='*/__pycache__' --exclude='*/.git' \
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
runuser -u livetranslate -- bash -c 'cd "$1/app" && npm ci' _ "$source_root"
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
    fi
  fi
done
# Verify each isolated environment can actually use the selected CUDA device.
for service in speech translation-hymt omnivoice; do
  runuser -u livetranslate -- "$source_root/ai-services/$service/.venv/bin/python" -c 'import torch; assert torch.cuda.is_available(), "CUDA is unavailable"; assert torch.cuda.get_device_capability(0) == (12, 0), "Expected CUDA compute capability 12.0"; assert torch.cuda.is_bf16_supported(), "GPU does not support BF16"; print("CUDA ready:", torch.cuda.get_device_name(0))'
done
runuser -u livetranslate -- "$source_root/ai-services/omnivoice/.venv/bin/python" -c 'import flashinfer; print("FlashInfer:", flashinfer.__version__)'
# Provision all models while network access is available.
runuser -u livetranslate -- bash -c 'cd "$1/ai-services/translation-hymt" && .venv/bin/python download_model.py' _ "$source_root"
runuser -u livetranslate -- "$source_root/ai-services/speech/.venv/bin/python" -c 'from faster_whisper.utils import download_model; download_model("large-v3")'
runuser -u livetranslate -- "$source_root/ai-services/omnivoice/.venv/bin/python" -c 'from huggingface_hub import snapshot_download; snapshot_download("k2-fsa/OmniVoice"); snapshot_download("eustlb/higgs-audio-v2-tokenizer")'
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
app_env="$source_root/app/.env"
if [[ ! -f $app_env ]]; then
  umask 077
  cat > "$app_env" <<ENV
DATABASE_URL="postgresql://livetranslate_app:$DB_PASSWORD@127.0.0.1:5432/livetranslate_app?schema=public"
NEXTAUTH_URL="https://localhost:3000"
NEXTAUTH_SECRET="$AUTH_SECRET"
TRANSLATION_SERVICE_URL="http://127.0.0.1:8009"
NEXT_PUBLIC_TRANSLATION_SERVICE_URL="http://127.0.0.1:8009"
NEXT_PUBLIC_TRANSLATION_API="http://127.0.0.1:8009"
ENV
fi
mkdir -p "$source_root/app/certificates"
if [[ ! -f "$source_root/app/certificates/livetranslate-key.pem" || ! -f "$source_root/app/certificates/livetranslate-cert.pem" ]]; then
  openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 825 \
    -keyout "$source_root/app/certificates/livetranslate-key.pem" \
    -out "$source_root/app/certificates/livetranslate-cert.pem" \
    -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'
fi
chown -R livetranslate:livetranslate "$source_root/app/certificates"
chmod 600 "$source_root/app/certificates/livetranslate-key.pem"
chown livetranslate:livetranslate "$app_env"
chmod 600 "$app_env"
runuser -u livetranslate -- bash -c 'cd "$1/app" && npx prisma generate && npx prisma migrate deploy' _ "$source_root"
printf '%s\n' 'Installation finished. Your database and configuration will be preserved on retry.'
