#!/bin/bash
# Build the upstream BSD-3-Clause MediaRemote adapter from a pinned revision.
set -eu
dest="$1"
src=.build/now-src
rev=ca788dc4375c50433e64c7891a8002eda2018a3d
if [ ! -d "$src" ]; then
    git clone --quiet --depth 1 --branch v0.9.1 https://github.com/ungive/mediaremote-adapter.git "$src"
fi
test "$(git -C "$src" rev-parse HEAD)" = "$rev"
test -z "$(git -C "$src" status --porcelain)"
mkdir -p "$dest/Frameworks" "$dest/Resources"
clang -O2 -fobjc-arc -dynamiclib -framework Foundation -framework AppKit -framework UniformTypeIdentifiers \
    -I"$src/include" -I"$src/src" "$src"/src/{adapter,private,utility}/*.m \
    -install_name @rpath/MediaRemoteAdapter.dylib -o "$dest/Frameworks/MediaRemoteAdapter.dylib"
codesign --force --sign - "$dest/Frameworks/MediaRemoteAdapter.dylib"
cp "$src/LICENSE" "$dest/Resources/MediaRemote-LICENSE.txt"
cp "$src/bin/mediaremote-adapter.pl" "$dest/Resources/"
# The adapter expects the framework basename inside a .framework directory.
mkdir -p "$dest/Resources/MediaRemoteAdapter.framework"
ln -sfn ../../Frameworks/MediaRemoteAdapter.dylib "$dest/Resources/MediaRemoteAdapter.framework/MediaRemoteAdapter"
