#!/bin/bash
set -eu
cd "$(dirname "$0")"
export CLANG_MODULE_CACHE_PATH="$PWD/.build/modules"
app=Gekka.app/Contents
mkdir -p "$app/MacOS" "$app/Resources"
mkdir -p .build/Gekka.iconset
swift mac/Icon.swift
cp .build/Gekka.icns "$app/Resources/"
clang -O2 -Idriver -c mac/USB.c -o .build/USB.o
clang -O3 -c mac/Filter.c -o .build/Filter.o
swiftc -import-objc-header mac/Bridge.h .build/Filter.o .build/USB.o -framework IOKit -swift-version 5 -O mac/NowPlaying.swift mac/Desktop.swift mac/Routes.swift mac/Equalizer.swift mac/Spectrum.swift mac/main.swift -o "$app/MacOS/Gekka"
bash scripts/build-media.sh "$app"
cp -R web "$app/Resources/"
cp mac/Info.plist "$app/"
codesign --force --sign - Gekka.app
codesign --verify --strict Gekka.app
