#!/bin/sh
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
case "${1:-wasm}" in
  native)
    "${CXX:-g++}" -O2 -std=c++17 "$source_dir/core.cpp" -o "$source_dir/core-native"
    ;;
  wasm)
    mkdir -p "$source_dir/../engine"
    "${EMXX:-em++}" "$source_dir/core.cpp" -O2 -std=c++17 \
      -sMODULARIZE=1 -sEXPORT_NAME=StockCore \
      -sEXPORTED_FUNCTIONS='["_run_json"]' \
      -sEXPORTED_RUNTIME_METHODS='["ccall"]' \
      -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=8388608 \
      -sENVIRONMENT=web,node -sDISABLE_EXCEPTION_CATCHING=0 \
      -o "$source_dir/../engine/core.js"
    ;;
  *) printf '%s\n' 'Usage: sh build.sh [native|wasm]' >&2; exit 2 ;;
esac
