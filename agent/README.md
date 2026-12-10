# Devil Dealer Agent v3

Ham hesap kuyruğundan otomatik Riot girişi. Giriş sonrası hesap yönetim ekranında durur, hesap özetini snapshot olarak kaydeder.

## Akış
`raw_accounts` satırı → claim → kullanıcı adı → şifre → hCaptcha (2Captcha) → 2FA kodu (IMAP) → `account.riotgames.com` → snapshot → çıkış.

## Gereksinimler
`.env`:
- `SUPABASE_URL`, `SUPABASE_KEY` — kuyruk
- `TWOCAPTCHA_KEY` — hCaptcha
- `GMAIL_APP_PASSWORD` — Gmail için yedek uygulama şifresi
- `BROWSER_CHANNEL=chrome`, `HEADLESS=0`

`npx patchright install chrome` bir kez çalıştırılmalı.

## Komutlar
- `npm start` — claim + giriş + snapshot, bitince kapanır
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruğa ekle
- `npm run watch` — aralıklı sadece okuma
- `npm run legacy` — eski DOM akışı (agent.js)

## Çıkış kodları
`0` başarılı | `1` hata | `2` giriş doğrulanamadı | `3` kuyruk boş

## Yapı
- `riot-login.js` — giriş akışı, claim, checkpoint
- `riot-agent.js` — oturum, API okuma, snapshot, rapor
- `lib/captcha.js` — hCaptcha tespiti, 2Captcha, token enjeksiyonu, manuel yedek
- `lib/mailbox.js` — IMAP çözücü (MX, sağlayıcı tablosu, Spam taraması)
- `tools/` — kuyruk ekleme, requeue, mail testi
- `tools/patches/` — uygulanmış yamalar (tarihsel)
- `lib/legacy/` — kullanılmayan eski modüller

## Notlar
- Profil `data/profile/<hash>` — hesap başına izole, cihaz 30 gün hatırlanır
- Şifre/kod loglanmaz, `data/` commit edilmez
- Şifre ve email değiştirme henüz yok, sadece giriş + okuma
