@AGENTS.md

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

graphify is NOT on PATH. Wherever a rule below says `graphify ...`, run it as
`PYTHONIOENCODING=utf-8 C:/Users/douay/.graphify-venv/Scripts/graphify.exe ...` from the project root.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Mimari: panel arayüz, agent otomasyon

`src/modules/riot-account-manager/` (RAM) **arayüzdür**: hesap ekleme, işlem akışı, adım takibi, reveal. Riot girişini, captcha'yı, 2FA'yı ve mail/şifre değişimini **agent süreci** yapar.

Akış: RAM'de **Otomatik ilerle** → modül hesabı `raw_accounts` kuyruğuna yazar (`agent:` işareti işleme yazılır) → `agent` (`npm run listen`, `riot-login.js --loop`) satırı claim eder → giriş → captcha (solver varsa otomatik, yoksa pencere öne gelir, operatör çözer) → IMAP 2FA → mail/şifre değişimi → `accounts` stoğuna kayıt (`#VAL-xxxx`) → satır `done`. Modül 2,5 sn'de bir `raw_accounts` durumunu okuyup işlemi ilerletir (captcha anında `VERIFICATION_REQUIRED`), sonunda `COMPLETED` yapar.

Kurallar:
- Panel `agent/` dosyalarına import ile bağlanmaz; tek bağ **Supabase `raw_accounts` tablosu**. İki taraf ayrı süreç.
- Panelde Riot penceresi açılmaz, captcha çözülmez: bunlar agent'ta (`lib/captcha.js`, `lib/human.js`).
- `RIOT_AM_AGENT_MODE=false` eski davranışa (modülün kendi tarayıcı sürücüsü) döner.
- Agent sırrı `agent/.env` (Supabase service key, CAPSOLVER_KEY); panelin `.env.local`'i RAM anahtarları + Supabase.
- Sırlar loglanmaz; `agent/.env`, `.env.local`, `agent/data/`, `agent/profiles/` commit edilmez.
- Agent manuel captcha için gözetimsiz çalışmaz: solver anahtarı yoksa pencere görünür açılır (`HEADLESS_KEEP=1` ile zorlanabilir).
- 2FA `lib/mailbox.js` (IMAP) ile okunur; `totp_secret` varsa `lib/totp.js`.
- Banka kartı köprüsü `src/lib/ram-bridge.ts`: kart butonu RAM hesabını bulur/oluşturur, kimlik bilgilerini tazeler, işlemi agent'a devreder. Geçmiş `riot_operations`/`riot_am_events` içinde kalıcıdır; kart detayında listelenir.

## Ajan orkestrasyonu (ham hesap otomasyonu)

Ana oturum **Opus** (`.claude/settings.json` → `model: opus`) ve SADECE yonetir + denetler. Operasyonel isi iki **Haiku** alt ajan yapar (`.claude/agents/`):

| Alt ajan | Model | Ne zaman |
|---|---|---|
| `hesap-girisci` | haiku | Kullanici ham hesap verdiginde ("kuyruga ekle", `kullanici:sifre:mail:mailsifresi` satirlari). Dogrular, mukerrerleri atlar, `npm run bulk` ile ekler, dinleyiciyi kontrol eder. |
| `kuyruk-denetci` | haiku | Durum sorulunca, ekleme sonrasi denetimde, bir giris takilinca. Hatalari siniflandirir, dinleyiciyi baslatir, takili satiri tek tek requeue eder. |

Ana ajan kurallari:
- Hesap ekleme ve kuyruk operasyonunu kendisi YAPMAZ; ilgili alt ajana devreder (Agent aracinda `subagent_type` = ajan adi). Iki ajanin bagimsiz isleri ayni mesajda paralel cagrilir.
- Denetim: alt ajan raporundan sonra `cd agent && npm run -s status` ile tek komutla sonucu dogrular; rapor ile durum uyusmazsa duzeltmeyi ayni ajana geri gonderir.
- Alt ajan `ANA_AJANA` satirinda kullanicidan bir sey istiyorsa (Gmail uygulama sifresi, captcha, yanlis sifre) bunu kullaniciya tek cumleyle iletir.
- Kod degisikligi (agent/ ya da src/) gerekiyorsa bunu alt ajana vermez; kendisi planlar ve kullaniciya sunar.

Otomatik giris zinciri: panel ya da `hesap-girisci` -> kuyruk -> claim -> kullanici adi/sifre -> captcha (solver) -> 2FA (IMAP) -> hesap ekrani -> mail/sifre degisimi -> stok kaydi.
Ayrinti: `agent/CLAUDE.md`.
