#!/usr/bin/env bash
# The EXELYN AI installer moved to /install.sh
# This shim keeps old `curl ... github.io ... | bash` one-liners working.
set -euo pipefail
exec bash -c "$(curl -fsSL /install.sh)"
