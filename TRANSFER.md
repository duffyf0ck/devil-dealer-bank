# Taşıma
Kaynak (çalışan kod): agent/riot-login.js, agent/lib/captcha.js, agent/lib/mailbox.js, agent/lib/human.js, agent/riot-agent.js
Hedef: src/modules/riot-account-manager/ (riot/playwright.driver.ts, services/orchestrator.ts, providers/email/)

İş: panelden ham hesap eklenince kendiliğinden giriş yapılsın. Captcha 2Captcha ile çözülsün, 2FA kodu IMAP ile okunsun, hesap yönetim sayfasına kadar gidilsin. Sonra durulsun (LOGIN_ONLY).

Kurallar:
- Mantığı TS'e çevir, modülün mevcut arayüz ve tiplerini koru.
- Env: TWOCAPTCHA_KEY, GMAIL_APP_PASSWORD, LOGIN_ONLY=1, MAX_CONCURRENCY=1.
- Kaynaktaki sertleştirmeleri koru: captcha erken yakalama, 3 tur yeniden deneme, token doğrulama, "captcha timed out" sonrası sayfa yenileme, giriş doğrulamasını /api/account/v1/user 200 ile yapma.
- Hesap bilgileri arayüzden girilir, CLI flag yok.
- Dal: feat/riot-am-after-login-ref. Push onayla.

Doğrulama: npm run dev, panelden hesap ekle, agent/logs/panel.log izle, tıkanan yeri düzelt.
