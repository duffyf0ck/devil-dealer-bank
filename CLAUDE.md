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
- Sifre/mail sifresi/2FA kodu hicbir rapora, loga, commit'e yazilmaz; `agent/.env` ve `data/` commit edilmez.

Otomatik giris zinciri: panel ya da `hesap-girisci` → `raw_accounts` (pending) → `npm run listen` (riot-login.js --loop) birkac saniyede claim eder → kullanici adi/sifre → 2FA (IMAP) → hesap ekrani + snapshot → `step=login_done`.
Ayrinti: `agent/CLAUDE.md`.
