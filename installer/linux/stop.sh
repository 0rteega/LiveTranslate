#!/usr/bin/env bash
set -Eeuo pipefail
state=$HOME/.local/state/livetranslate
root=/opt/livetranslate/source
for name in app omnivoice translation speech; do
  pidfile="$state/$name.pid"
  [[ -f $pidfile ]] || continue
  pid=$(cat "$pidfile")
  if [[ $pid =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null && [[ -r /proc/$pid/cmdline ]] && tr '\0' ' ' < "/proc/$pid/cmdline" | grep -Fq "$root"; then
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
    echo "Stopped $name."
  fi
  rm -f "$pidfile"
done
