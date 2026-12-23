import type { ContentView, SkinView } from '@/modules/account-content/domain/types'
import { sortSkins } from '@/lib/content-view'

/**
 * İlan görseli: hesabın bütün skinleri tek resimde (İngilizce, G2G alıcısı için). Tarayıcıda çizilir, bir yere
 * gönderilmez. Kullanıcı adı, Riot ID, mail ve hesap kodu yazılmaz.
 */

const WIDTH = 1600
const PAD = 40
const COLUMNS = 8
const GAP = 12
const CELL_HEIGHT = 136
const HEADER = 120
const COLORS = { page: '#0B0E17', cell: '#131722', line: '#2A3050', text: '#F1F2F8', dim: '#A9AEC6' }

export interface ImageCell { skin: SkinView; x: number; y: number; width: number; height: number }
export interface ImagePlan { width: number; height: number; title: string; facts: string; cells: ImageCell[] }

/** Yerleşim; skinler okunamadıysa ya da yoksa null. En değerliler üstte. */
export function planImage(view: ContentView): ImagePlan | null {
  if (!view.skins?.length) return null
  const number = (n: number) => n.toLocaleString('en-US')
  const width = (WIDTH - 2 * PAD - (COLUMNS - 1) * GAP) / COLUMNS
  const cells = sortSkins(view.skins, 'value').map((skin, i) => ({
    skin, width, height: CELL_HEIGHT,
    x: PAD + (i % COLUMNS) * (width + GAP),
    y: PAD + HEADER + Math.floor(i / COLUMNS) * (CELL_HEIGHT + GAP),
  }))
  const { rank, wallet, agents, level } = view
  return {
    width: WIDTH,
    height: cells[cells.length - 1].y + CELL_HEIGHT + PAD,
    title: ['VALORANT', view.cardRegion, rank?.current.label, `${cells.length} ${cells.length === 1 ? 'Skin' : 'Skins'}`].filter(Boolean).join('  |  '),
    facts: [
      level !== null ? `Level ${level}` : null, rank?.peak ? `Peak ${rank.peak.label}` : null, wallet ? `${number(wallet.vp)} VP` : null,
      wallet?.radianite ? `${number(wallet.radianite)} Radianite` : null, agents ? `${agents.filter(a => a.owned).length}/${agents.length} Agents` : null,
    ].filter(Boolean).join('   ·   '),
    cells,
  }
}

/** Ad en çok iki satıra sığar; sığmayan son satır "…" ile biter. */
export function wrapName(name: string, fits: (text: string) => boolean): string[] {
  const lines: string[] = []
  let line = ''
  const words = name.split(' ')
  for (const [i, word] of words.entries()) {
    const next = line ? `${line} ${word}` : word
    if (fits(next) || !line) { line = next; continue }
    lines.push(line)
    line = word
    if (lines.length === 1) continue
    line = [line, ...words.slice(i + 1)].join(' ')
    break
  }
  lines.push(line)
  const kept = lines.length > 2 ? [lines[0], `${lines[1]} ${lines[2]}`] : lines
  return kept.map(text => { let cut = text; while (!fits(cut) && cut.length > 2) cut = `${cut.replace(/…$/, '').slice(0, -1).trimEnd()}…`; return cut })
}

/** Resim gelmezse skin yine adıyla yer alır. */
function loadIcon(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  return new Promise(resolve => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    // Galeride görünen resim önbellekte izin başlığı olmadan durur ve çizime alınamaz; ayrı adres yeniden ister.
    image.src = `${url}?ilan`
  })
}

/** `missing`: resmi alınamayan skin sayısı; görselde yalnızca adları yazar. */
export async function drawListingImage(view: ContentView, fontFamily: string): Promise<{ blob: Blob; missing: number }> {
  const plan = planImage(view)
  if (!plan) throw new Error('Bu hesapta gösterilecek skin yok.')
  const canvas = document.createElement('canvas')
  canvas.width = plan.width
  canvas.height = plan.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Tarayıcı görsel oluşturamadı.')
  const icons = await Promise.all(plan.cells.map(c => loadIcon(c.skin.icon)))

  ctx.fillStyle = COLORS.page
  ctx.fillRect(0, 0, plan.width, plan.height)
  ctx.textBaseline = 'top'
  ctx.fillStyle = COLORS.text
  ctx.font = `600 40px ${fontFamily}`
  ctx.fillText(plan.title, PAD, PAD, plan.width - 2 * PAD)
  ctx.fillStyle = COLORS.dim
  ctx.font = `400 22px ${fontFamily}`
  ctx.fillText(plan.facts, PAD, PAD + 60, plan.width - 2 * PAD)

  ctx.font = `500 14px ${fontFamily}`
  ctx.textAlign = 'center'
  plan.cells.forEach(({ skin, x, y, width, height }, i) => {
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, 6)
    ctx.fillStyle = COLORS.cell
    ctx.fill()
    if (skin.tierColor) { ctx.globalAlpha = 0.12; ctx.fillStyle = skin.tierColor; ctx.fill(); ctx.globalAlpha = 0.5 }
    ctx.strokeStyle = skin.tierColor ?? COLORS.line
    ctx.stroke()
    ctx.globalAlpha = 1
    const icon = icons[i]
    if (icon) {
      const scale = Math.min((width - 24) / icon.width, 64 / icon.height)
      ctx.drawImage(icon, x + (width - icon.width * scale) / 2, y + 14 + (64 - icon.height * scale) / 2, icon.width * scale, icon.height * scale)
    }
    ctx.fillStyle = COLORS.text
    wrapName(skin.name, text => ctx.measureText(text).width <= width - 16).forEach((line, n) => ctx.fillText(line, x + width / 2, y + 90 + n * 19))
  })

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
  if (!blob) throw new Error('Görsel kaydedilemedi.')
  return { blob, missing: plan.cells.filter((c, i) => c.skin.icon && !icons[i]).length }
}
