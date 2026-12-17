# Riot Agent — calistirma sozlesmesi

Panel tek otomatik giris yoludur: `POST /api/raw-accounts` (Next proxy) -> `server.js` `POST /api/queue` ->
`data/queue.json` -> `runOne` claim -> giris -> guncelleme -> `accounts` stok kaydi. Panel `npm run serve`
ile konusur; `server.js` yalnizca `127.0.0.1` dinler ve `AGENT_API_KEY` ister.

CLI yolu (panelden bagimsiz) `raw_accounts` kuyrugunu kullanir ve ayni `runOne`'i cagirir.

Akis: ham hesap kuyruga eklenir -> ayni satir hemen claim edilir -> otomatik giris -> mail/sifre degisimi -> stok kaydi.

## Tetikleyici sozlesmesi
"ham hesapta kuyruga ekle" = TEK komut, ayri `npm start` beklenmez:

    npm run enqueue -- --user U --pass P --mail M --mailpass MP

- insert + giris birlikte calisir: `raw_accounts` insert -> `claimById(id)` (atomik, status guard'li) -> `runRow(row)` (riot-login.js).
- Varsayilan: giris sonrasi hesap yonetim ekraninda bekler (`--keep-open`). `--exit` ile tarayici kapanir, process cikar.
- `--no-login` = sadece kuyruk (eski davranis), exit 0. Satir sonra `npm start` ile islenir.
- `--totp T`, `--notes N` opsiyonel.
- Satir claim edilemezse (baska bir `npm start` onu aldiysa) `zaten isleniyor` yazar, exit 0 — cift isleme yok.
- Sadece riot-login.js yolu kullanilir; legacy riot.js / agent.js tetiklenmez.
- `claimById` icin `sql/02_claim_by_id.sql` (RPC `claim_raw_account_by_id`) bir kez calistirilmali; kurulmamissa ayni guard'li tek UPDATE'e duser.

## Komutlar
- `npm run serve` — panelin kullandigi HTTP kuyrugu (port 8788). Panel kapaliyken de kuyruk elle beslenebilir.
- `npm run listen` — `raw_accounts` tablosunu dinler: panelden eklenen her pending satir birkac saniye icinde alinir, giris yapilir, pencere acik kalir. Ayni kullanici adindan ikinci satir `failed` (tekrar) olarak isaretlenir. `POLL_SEC` (vars. 5).
- `npm start` — en eski pending'i claim + giris + snapshot, ekranda bekler (`--exit` ile kapanir).
- `npm run login -- --user U --pass P --mail M --mailpass MP` — tek hesap, kuyruga dokunmaz.
- `npm run enqueue -- --user U --pass P --mail M --mailpass MP` — kuyruga ekle + hemen otomatik giris.
- `npm run enqueue -- --no-login -- --user U ...` — sadece kuyruga ekle.
- `npm run login -- --claim` — `npm start` ile ayni (en eski pending).
- `npm run watch` — aralikli sadece okuma.
- `npm run legacy` — eski agent.js (kullanma).

## Cikis kodlari
0 basarili | 1 hata | 2 giris dogrulanamadi | 3 kuyruk bos

## Kurallar
- Sifre/kod loglanmaz, `data/` commit edilmez.
- `CAPTCHA — coz` satiri duserse kullaniciya haber ver, 180 sn bekle.
- 2FA kodu `current_email` uzerinden IMAP ile alinir; `totp_secret` varsa TOTP.
- `step: login_done` = giris dogrulandi.
- Basarisiz satir `attempts` artirilarak `pending`'e doner, 3'te `failed` (tarayici acilamazsa da). Satir `processing`'de kilitli kalmaz.
- `processing`'de takili kalan satiri `releaseStuck` (`STUCK_MINUTES`, vars. 20) `npm start` basinda acar.
- Sifre/email degistirme `lib/account-update.js`; basarili giris sonrasi stok kaydi `lib/engine.js` (`toStock`).
