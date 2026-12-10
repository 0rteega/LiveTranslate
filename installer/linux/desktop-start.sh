#!/usr/bin/env bash
set -Eeuo pipefail
/usr/sbin/service postgresql start
/usr/sbin/runuser -u livetranslate -- /bin/bash /opt/livetranslate/source/installer/linux/start.sh
echo "LiveTranslate startup complete."
