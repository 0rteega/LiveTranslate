#!/usr/bin/env bash
set -Eeuo pipefail
cd /opt/livetranslate/source/app
exec /opt/livetranslate/node/bin/node --env-file=.env --import tsx scripts/provision-first-admin.ts
