#!/usr/bin/env bash
set -euo pipefail

test -f /etc/livetranslate-installer
test -x /usr/bin/psql
/usr/sbin/service postgresql start >/dev/null
has_admin=$(/usr/sbin/runuser -u postgres -- /usr/bin/psql -XAt -v ON_ERROR_STOP=1 \
  -d livetranslate_app -c 'SELECT EXISTS (SELECT 1 FROM public."User" WHERE role = '\''admin'\'' AND approved);')
test "$has_admin" = t
