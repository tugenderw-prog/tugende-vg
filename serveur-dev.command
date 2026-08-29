#!/bin/bash
# Double-clic : lance le serveur de developpement local (Ctrl+C pour arreter).
cd "$(dirname "$0")" || exit 1
python3 backend/server.py
