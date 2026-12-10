# Görev
port/ altındaki 5 JS dosyasını src/modules/riot-account-manager/ içine TypeScript olarak taşı. Sadece dosya yaz, çalıştırma yok.

Eşleşme:
- 01-giris.js -> riot/playwright.driver.ts
- 02-bulmaca.js -> riot/verify.ts
- 03-posta-kodu.js -> providers/email/imap.provider.ts
- 04-insan.js -> riot/human.ts
- 05-oturum.js -> riot/session.ts

Korunacak davranış: bulmayı erken yakala, 3 kez yeniden dene, çözümü doğrula, süre aşımında sayfayı yenile, girişi /api/account/v1/user 200 ile doğrula, oturum profilini kilitle.

Env: TWOCAPTCHA_KEY, GMAIL_APP_PASSWORD, LOGIN_ONLY=1.
Dal: feat/riot-am-after-login-ref.
