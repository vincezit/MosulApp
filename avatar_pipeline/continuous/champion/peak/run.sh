#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export XDG_CACHE_HOME="$(mktemp -d /tmp/peak-art.XXXXXX)"
export OPENBLAS_NUM_THREADS=1
B=${BLENDER_BIN:-/home/vincent/Downloads/blender-5.2.3-linux-x64/blender}
P=${SCIENCE_PYTHON:-/home/vincent/miniforge3/envs/science/bin/python}
build() {
  case "$1" in
    source|review|verify)
      "$B" -b --factory-startup -noaudio --python-exit-code 1 --python "$PWD/$1.py" --python-expr 'import os,sys;sys.stdout.flush();sys.stderr.flush();os._exit(0)' -- "$2" ;;
    sculpt|occlusion) "$P" "$1.py" "$2" ;;
    *) exit 2 ;;
  esac
}
mkdir -p review maps
if [ "$#" -eq 0 ]; then set -- source occlusion sculpt review verify; fi
for task in "$@"; do
  build "$task" male & a=$!
  build "$task" female & b=$!
  wait "$a"
  wait "$b"
done
