@AGENTS.md

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure and cross-file relationships.

graphify is NOT on PATH. Wherever a rule below says `graphify ...`, run it as
`PYTHONIOENCODING=utf-8 C:/Users/douay/.graphify-venv/Scripts/graphify.exe ...` from the project root.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before the first grep, search or source-file read for a codebase question, and include this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.

## Mimari: panel arayüzü, agent otomasyonu

`src/modules/riot-account-manager/` (RAM) arayüz ve işlem akışı katmanıdır: hesap ekleme, işlem yönetimi,
adım takibi ve credential reveal. Riot oturum açma, captcha, 2FA ve mail/şifre güncelleme işlemlerini
ayrı `agent/` süreci yürütür.

Akış: RAM'de **Otomatik ilerle** → modül hesabı `raw_accounts` kuyruğuna `agent:<rawId>` işaretiyle yazar
→ `agent` (`npm run listen`, `riot-login.js --loop`) satırı claim eder → giriş → captcha (çözüm anahtarı
varsa otomatik, yoksa pencere öne gelir, operatör çözer) → IMAP 2FA → mail/şifre güncelleme → satır `done`.
Modül 2,5 sn'de bir `raw_accounts` durumunu okuyup işlemi ilerletir (captcha anında `VERIFICATION_REQUIRED`),
sonunda `COMPLETED` yapar. **Agent hiçbir kuyruk satırında `accounts` tablosuna otomatik stok kartı açmaz**;
RAM hesapları ile banka stok kartları ayrı kategorilerdir. Aynı kullanıcı adından tek kart varsa satırın
`result_account_id` alanı o karta bağlanır; yeni kart panelden `+ Yeni hesap` ile elle eklenir.

Kurallar:
- Panel `agent/` dosyalarına import ile bağlanmaz; süreçler arası tek veri bağı Supabase'dir (`raw_accounts` kuyruğu ve RAM tabloları). İki taraf ayrı süreçtir.
- Hesap içeriği okuyucusu (`src/modules/account-content/`) operatörün istediği hesap için Riot Client'ın giriş alanlarını doldurur ve giriş düğmesine bir kez basar. Riot mail kodu isterse kodu kartın kendi mail kutusundan IMAP ile okuyup bir kez yazar (`mail/mailbox.ts`; agent'ı kullanmaz, hesapta bir şey değiştirmez). Mail hizmeti `MAIL_SOURCE` ile `mail/registry.ts` üzerinden seçilir; yeni hizmet `MailSource` sözleşmesini uygular ve `tests/support/mail-source-contract.ts` ile denenir. Yanlış şifrede ya da kod alınamazsa hesabı işaretleyip sıradakine geçer; captcha'da durur ve operatöre bırakır, captcha çözmez. Ham hesap akışının captcha ve 2FA işlemleri agent'ta yapılır (`agent/lib/captcha.js`, `agent/lib/mailbox.js`).
- `RIOT_AM_AGENT_MODE=true` (varsayılan) girişi agent'a devreder; `false` eski davranışa (modülün kendi Playwright sürücüsü) döner.
- Agent sırrı `agent/.env` (Supabase service key, `CAPSOLVER_KEY`/`TWOCAPTCHA_KEY`, `GMAIL_APP_PASSWORD`); panelin `.env.local` dosyası RAM anahtarları ve Supabase ayarlarını tutar.
- Sırlar loglanmaz; `agent/.env`, `.env.local`, `agent/data/`, `agent/logs/` commit edilmez.
- Agent manuel captcha için gözetimsiz çalışmaz: çözüm anahtarı yoksa pencere görünür açılır (`HEADLESS_KEEP=1` ile zorlanabilir).
- 2FA `agent/lib/mailbox.js` (IMAP) ile okunur; `totp_secret` varsa `agent/lib/totp.js`. Gmail'de hesabın kendi mail şifresi reddedilirse `GMAIL_APP_PASSWORD` bir kez yedek olarak denenir.
- Banka kartı köprüsü `src/lib/ram-bridge.ts`: kart butonu RAM hesabını bulur/oluşturur, kimlik bilgilerini tazeler, işlemi agent'a devreder. Geçmiş `riot_operations` / `riot_operation_events` tablolarında kalıcıdır; kart detayında listelenir.
- Profil klasörü `agent/data/profile/<sha1(user|mail)>` ile ayrılır. Aynı kullanıcı adı farklı bölgelerde olabilir; sadece kullanıcı adına göre anahtar kullanılmaz.
- `agent/riot-login.js` içindeki oturum doğrulaması `onAccountPanel` önce görünür "Sign out" bağlantısına, yoksa `/api/account/v1/user` 200 yanıtına bakar.
- Şifre formu `#riot-account` bölümündeki `input[type="password"]` sırasıyla doldurulur: 0 mevcut, 1 yeni, 2 onay. Form alanlarının `name`/`id` özelliği yoktur.

## Ajan orkestrasyonu (ham hesap otomasyonu)

Ana oturum **Opus** (`.claude/settings.json` → `model: opus`) operasyonları yalnızca yönetir ve denetler. Operasyonel işi iki **Haiku** alt ajan yapar (`.claude/agents/`):

| Alt ajan | Model | Ne zaman |
|---|---|---|
| `hesap-girisci` | haiku | Kullanıcı ham hesap verdiğinde ("kuyruğa ekle", `kullanici:sifre:mail:mailsifresi` satırları). Doğrular, mükerrerleri atlar, uygun kuyruk komutuyla ekler, dinleyiciyi kontrol eder. |
| `kuyruk-denetci` | haiku | Durum sorulduğunda, ekleme sonrası denetimde veya bir giriş takıldığında. Hataları sınıflandırır, dinleyiciyi başlatır, takılı satırı requeue eder. |

Ana ajan kuralları:
- Hesap ekleme ve kuyruk operasyonunu kendisi yapmaz; ilgili alt ajana devreder (Agent aracında `subagent_type` = ajan adı). Bağımsız işler aynı mesajda paralel çağrılabilir.
- Denetim: alt ajan raporundan sonra `cd agent && npm run -s status` ile sonucu doğrular; rapor ile durum uyuşmazsa düzeltmeyi aynı ajana geri gönderir.
- Alt ajan `ANA_AJANA` satırında kullanıcıdan bir şey istiyorsa (Gmail uygulama şifresi, captcha, yanlış şifre) bunu kullanıcıya tek cümleyle iletir.
- Kod değişikliği (`agent/` veya `src/`) gerekiyorsa bunu alt ajana vermez; kendisi planlar ve kullanıcıya sunar.

Otomatik giriş zinciri: panel ya da `hesap-girisci` → kuyruk → claim → kullanıcı adı/şifre → captcha (çözüm servisi veya operatör) → 2FA (IMAP) → hesap ekranı → mail/şifre güncelleme. Stok kartı oluşturma ayrı ve elle yapılan bir işlemdir.
Ayrıntı: `agent/CLAUDE.md` · Ürün dokümantasyonu: `README.md`, `docs/SISTEM-HARITASI.md`.
