#!/bin/bash
PLIST_LABEL="com.devildealer.agent"
PLIST_PATH="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"

launchctl unload "$PLIST_PATH" 2>/dev/null && echo "✓ Agent durduruldu" || echo "⚠ Agent zaten çalışmıyordu"
rm -f "$PLIST_PATH" && echo "✓ LaunchAgent kaldırıldı"
