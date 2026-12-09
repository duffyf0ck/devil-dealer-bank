# Devil Dealer Agent v2

Ham Riot hesabı → yeni cPanel mailbox → şifre değişimi → email değişimi → doğrulama → stok.

## Kurulum
1. `sql/01_extend_raw_accounts.sql` dosyasını Supabase'de bir kez çalıştır.
2. `.env.example` → `.env`, doldur.
3. `npm i && npx patchright install chrome`
4. `npm start`

## Katmanlar
- **Önleme:** patchright + hesap başına kalıcı profil + sticky residential proxy + tutarlı fingerprint.
- **Otomatik çözüm:** CapSolver üzerinden hCaptcha/Arkose token, proxy'li task, form enjeksiyonu.
- **Düşüş:** `CAPSOLVER_KEY` yoksa pencere öne alınır, `MANUAL_CAPTCHA_TIMEOUT_SEC` kadar beklenir, akış devam eder.

## State machine
`login → login_done → password_done → email_done → verified`

Şifre değiştiği anda `raw_accounts.password` yeni şifreye yazılır; crash sonrası retry doğru şifreyle sürer.
`claim_raw_account()` atomik sahiplenir, `release_stuck_raw_accounts()` 20 dk sonra kilitleri açar.

## v2 değişiklikleri
- imap.js sözdizimi hatası giderildi → lib/mailbox.js
- captcha tespiti + solver + manuel fallback
- TOTP 2FA desteği
- email akışı doğru sıraya alındı (mevcut mail kodu → yeni mail onay linki)
- değişim sonrası re-login doğrulaması
- proxy / kalıcı profil / fingerprint sertleştirme
- atomik kuyruk, stuck-reaper, checkpoint, otomatik şifre üretimi
- cPanel local-part sanitizasyonu, hesap kodu için sequence
