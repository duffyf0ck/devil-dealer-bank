# agent/ — İZOLE ALT SİSTEM

- Bu klasör ayrı bir Node sürecidir. `src/` içinden **hiçbir** dosya burayı import etmez.
- TypeScript projesine dahil değildir; `next build` / `eslint` bunu taramaz.
- `.claude/settings.json` içinde `agent/**` için Read/Edit/Write deny kuralı vardır.
- Değiştirmeden önce oku; yeni bağımlılık eklerken `agent/package.json` kullan.
