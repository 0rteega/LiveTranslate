#!/usr/bin/env bash
set -Eeuo pipefail
base=/opt/livetranslate
root=$base/source
state=$HOME/.local/state/livetranslate
mkdir -p "$state"
chmod 700 "$state"
export PATH="$base/node/bin:/usr/local/cuda-13.0/bin:$PATH"
export CUDA_HOME=/usr/local/cuda-13.0
export LD_LIBRARY_PATH="/usr/local/cuda-13.0/lib64:${LD_LIBRARY_PATH:-}"
# Older installs already provisioned both GPU extensions.
speech_gpu=true
omnivoice_flashinfer=true
if [[ -f "$base/gpu-extensions.conf" ]]; then
  speech_gpu=$(sed -n 's/^speech_gpu=//p' "$base/gpu-extensions.conf")
  omnivoice_flashinfer=$(sed -n 's/^omnivoice_flashinfer=//p' "$base/gpu-extensions.conf")
fi
export OMNIVOICE_ENABLE_FLASHINFER="${OMNIVOICE_ENABLE_FLASHINFER:-$omnivoice_flashinfer}"
export OMNIVOICE_ENABLE_CUDA_GRAPH="${OMNIVOICE_ENABLE_CUDA_GRAPH:-$omnivoice_flashinfer}"
if [[ $omnivoice_flashinfer == true ]]; then
  export TORCH_CUDA_ARCH_LIST="${TORCH_CUDA_ARCH_LIST:-12.0}"
  export FLASHINFER_CUDA_ARCH_LIST="${FLASHINFER_CUDA_ARCH_LIST:-12.0f}"
fi

start_service() {
  local name=$1 dir=$2 port=$3 health=$4
  shift 4
  local pidfile="$state/$name.pid" log="$state/$name.log" pid
  if [[ -f $pidfile ]]; then
    pid=$(cat "$pidfile")
    if [[ $pid =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null && [[ -r /proc/$pid/cmdline ]] && tr '\0' ' ' < "/proc/$pid/cmdline" | grep -Fq "$dir"; then
      echo "$name is already running."
      return
    fi
    rm -f "$pidfile"
  fi
  if ! python3 - "$port" <<'PY'
import socket, sys
s = socket.socket()
try: s.bind(('127.0.0.1', int(sys.argv[1])))
except OSError: sys.exit(1)
finally: s.close()
PY
  then echo "Port $port is already in use; cannot start $name." >&2; exit 1; fi
  echo "Starting $name..."
  (cd "$dir" && exec setsid "$@") > "$log" 2>&1 < /dev/null &
  pid=$!
  printf '%s\n' "$pid" > "$pidfile"
  for ((i=0; i<600; i++)); do
    if curl -kfsS --max-time 2 "$health" > /dev/null 2>&1; then echo "$name is ready."; return; fi
    if ! kill -0 "$pid" 2>/dev/null; then echo "$name exited. See $log" >&2; tail -n 25 "$log" >&2; exit 1; fi
    if (( i > 0 && i % 30 == 0 )); then echo "Waiting for $name..."; fi
    sleep 1
  done
  echo "$name did not become ready. See $log" >&2
  exit 1
}
speech_cuda="$root/ai-services/speech/.venv/ctranslate2-cuda12/nvidia"
speech_env=("LD_LIBRARY_PATH=$speech_cuda/cublas/lib:$speech_cuda/cudnn/lib:$LD_LIBRARY_PATH")
if [[ $speech_gpu != true ]]; then speech_env+=(LIVETRANSLATE_DEVICE=cpu); fi
start_service speech "$root/ai-services/speech" 8000 http://127.0.0.1:8000/health env "${speech_env[@]}" "$root/ai-services/speech/.venv/bin/python" -m uvicorn app:app --host 127.0.0.1 --port 8000
start_service translation "$root/ai-services/translation-hymt" 8009 http://127.0.0.1:8009/health "$root/ai-services/translation-hymt/.venv/bin/python" app.py
start_service omnivoice "$root/ai-services/omnivoice" 8004 http://127.0.0.1:8004/health "$root/ai-services/omnivoice/.venv/bin/python" -m uvicorn app:app --host 127.0.0.1 --port 8004
start_service app "$root/app" 3000 https://127.0.0.1:3000/api/setup "$base/node/bin/node" "$root/app/node_modules/tsx/dist/cli.mjs" server.ts --dev
# The server prints the code after checking the database; allow that check to finish.
if curl -kfsS https://127.0.0.1:3000/api/setup | grep -q '"setupRequired":true'; then
  for ((i=0; i<10; i++)); do
    grep -Fq 'First-time setup:' "$state/app.log" && break
    sleep 1
  done
  setup_line=$(grep -F 'First-time setup:' "$state/app.log" | tail -n 1 || true)
  [[ -z $setup_line ]] || printf '%s\n' "$setup_line"
fi
echo "Service logs: $state"
