#!/bin/bash
# Builds BraveGrab.app, so the recording permission covers only this app and not the terminal.
# Building again changes its signature: macOS then asks for the permission again.
set -e
cd "$(dirname "$0")"
mkdir -p BraveGrab.app/Contents/MacOS
cp Info.plist BraveGrab.app/Contents/
swiftc -O grab.swift -o BraveGrab.app/Contents/MacOS/BraveGrab
codesign --force --sign - BraveGrab.app
