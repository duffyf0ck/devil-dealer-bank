#!/bin/bash
set -e

AGENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLIST_LABEL="com.devildealer.agent"
PLIST_PATH="$HOME/Library/LaunchAgents/${PLIST_LABEL}.plist"
LOG_DIR="$AGENT_DIR/logs"
NODE_PATH="$(which node)"

echo ""
echo "  ⚡ Devil Dealer Agent – Kurulum"
echo "  ─────────────────────────────────"

# 1. npm install
echo "  → Bağımlılıklar yükleniyor..."
cd "$AGENT_DIR"
npm install --silent

# 2. Playwright browser
echo "  → Playwright browser indiriliyor..."
npx playwright install chromium --quiet 2>/dev/null || npx playwright install chromium 2>&1 | grep -v "^$"

# 3. .env kontrolü
if [ ! -f "$AGENT_DIR/.env" ]; then
  cp "$AGENT_DIR/.env.example" "$AGENT_DIR/.env"
  echo ""
  echo "  ⚠  .env dosyası oluşturuldu. Düzenlemeni gerektiren satır:"
  echo "     GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx"
  echo ""
  echo "  Gmail App Password almak için:"
  echo "     myaccount.google.com → Güvenlik → 2 Adımlı Doğrulama"
  echo "     → Uygulama Şifreleri → Yeni oluştur"
  echo ""
fi

# 4. Log klasörü
mkdir -p "$LOG_DIR"

# 5. LaunchAgent plist oluştur
cat > "$PLIST_PATH" << PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${PLIST_LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_PATH}</string>
    <string>${AGENT_DIR}/agent.js</string>
  </array>

  <key>WorkingDirectory</key>
  <string>${AGENT_DIR}</string>

  <key>EnvironmentVariables</key>
  <dict>
    <key>HOME</key>
    <string>${HOME}</string>
    <key>PATH</key>
    <string>/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin</string>
  </dict>

  <key>RunAtLoad</key>
  <true/>

  <key>KeepAlive</key>
  <true/>

  <key>ThrottleInterval</key>
  <integer>10</integer>

  <key>StandardOutPath</key>
  <string>${LOG_DIR}/agent.log</string>

  <key>StandardErrorPath</key>
  <string>${LOG_DIR}/agent-error.log</string>
</dict>
</plist>
PLIST

# 6. Varsa önce unload et, sonra load
launchctl unload "$PLIST_PATH" 2>/dev/null || true
launchctl load -w "$PLIST_PATH"

echo ""
echo "  ✅ Kurulum tamamlandı!"
echo ""
echo "  Agent durumu:"
launchctl list | grep "$PLIST_LABEL" | awk '{print "     PID: " $1 "  Status: " $2}'
echo ""
echo "  Logları görmek için:"
echo "     tail -f $LOG_DIR/agent.log"
echo ""
echo "  Durdurmak için:"
echo "     ./uninstall.sh"
echo ""
