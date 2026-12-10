# Riot Agent — calistirma sozlesmesi

Akis: panelden ham hesap eklenir -> `npm start` claim eder -> otomatik giris -> hesap yonetim ekrani -> snapshot -> cikis.

## Komutlar
- `npm start` — claim + giris + snapshot, bitince kapanir.
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap, kuyruga dokunmaz.
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruga ekle.
- `npm run watch` — aralikli sadece okuma.
- `npm run legacy` — eski agent.js (kullanma).

## Cikis kodlari
0 basarili | 1 hata | 2 giris dogrulanamadi | 3 kuyruk bos

## Kurallar
- Sifre/kod loglanmaz, `data/` commit edilmez.
- `CAPTCHA — coz` satiri duserse kullaniciya haber ver, 180 sn bekle.
- 2FA kodu `current_email` uzerinden IMAP ile alinir; `totp_secret` varsa TOTP.
- `step: login_done` = giris dogrulandi.
- Basarisiz satir `attempts` artirilarak `pending`'e doner, 3'te `failed`.
- Sifre/email degistirme henuz yok.
