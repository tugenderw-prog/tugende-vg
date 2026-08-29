#!/bin/bash
# Double-clic : ouvre le jeu dans le navigateur par defaut.
cd "$(dirname "$0")" || exit 1
open dist/TUGENDE.html
