#!/bin/bash
# The village as a small window on this Mac. Usage: tools/widget.sh install | build FOLDER | remove
# Needs Xcode or its command line tools (xcode-select --install).
set -e; D="$(cd "$(dirname "$0")/.." && pwd)"; ID=com.jeaimehp.agentvillage.widget; NAME="Agent Village.app"
build() { local A="$1/$NAME" T; T=$(mktemp -d); mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources" "$T/i.iconset"
  for s in 16 32 128 256 512; do sips -z $s $s "$D/phone/icon.png" --out "$T/i.iconset/icon_${s}x$s.png" >/dev/null; done; iconutil -c icns "$T/i.iconset" -o "$A/Contents/Resources/icon.icns"; rm -rf "$T"
  cat > "$A/Contents/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>$ID</string><key>CFBundleName</key><string>Agent Village</string><key>CFBundleExecutable</key><string>village</string><key>CFBundleIconFile</key><string>icon</string>
<key>CFBundlePackageType</key><string>APPL</string><key>CFBundleShortVersionString</key><string>1.0</string><key>CFBundleVersion</key><string>1</string><key>LSMinimumSystemVersion</key><string>14.0</string><key>LSUIElement</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict></dict></plist>
P
  swiftc -O -swift-version 5 -target "$(uname -m)-apple-macos14.0" "$D/mac/main.swift" -o "$A/Contents/MacOS/village"; codesign --force -s - "$A" 2>/dev/null; }
case "$1" in
build) [ -n "$2" ] || { echo "Which folder?"; exit 1; }; build "$2";;
install) T=$(mktemp -d); build "$T"; pkill -f "$HOME/Applications/$NAME/Contents/MacOS/village" || true; mkdir -p "$HOME/Applications"; rm -rf "$HOME/Applications/$NAME"; mv "$T/$NAME" "$HOME/Applications/"; rm -rf "$T"; sleep 1; open "$HOME/Applications/$NAME"; echo "Installed in ~/Applications. Its menu is the house in the menu bar.";;
remove) pkill -f "$HOME/Applications/$NAME/Contents/MacOS/village" || true; rm -rf "$HOME/Applications/$NAME"; echo "Removed.";;
*) echo "Usage: $0 install | build FOLDER | remove"; exit 1;; esac
