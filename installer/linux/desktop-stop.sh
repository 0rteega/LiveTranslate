#!/usr/bin/env bash
set -u
/usr/sbin/runuser -u livetranslate -- /bin/bash /opt/livetranslate/source/installer/linux/stop.sh
/usr/sbin/service postgresql stop
