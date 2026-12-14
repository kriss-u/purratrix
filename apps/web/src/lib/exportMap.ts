/**
 * Exporting a roadmap's map as a picture, an SVG or a PDF, in the reader's browser, from the same renderer that draws it on the page.
 *
 * @module
 */

import { renderRoadmapSvg, type CompiledGraph, type Registry, type Size } from '@purratrix/graph-core'

/** The file types the map can be exported as. */
export type ExportFormat = 'png' | 'jpeg' | 'svg' | 'pdf'

/** A file type as the export dialog offers it. */
export type FormatChoice = {
  /** The type. */
  key: ExportFormat
  /** What the dialog calls it. */
  name: string
  /** What it is good for, in a few words. */
  hint: string
}

/** The size of an exported picture (see `exportSize`). */
export type ExportSize = Size & {
  /** The scale used, after the limits lowered it for a very large map. */
  scale: number
}

/** What the reader chose in the export dialog. */
export type ExportOptions = {
  /** The file type. */
  format: ExportFormat
  /** 0 to 1. Used by JPEG, and by PDF, which holds the map as a JPEG picture. */
  quality: number
  /** How many pixels per map unit for PNG, JPEG and PDF. */
  scale: number
  /** PNG and SVG only; JPEG and PDF cannot be see-through. */
  transparent: boolean
}

/** The file types, in the order the dialog lists them. */
export const FORMATS: FormatChoice[] = [
  { key: 'png', name: 'PNG', hint: 'Sharp picture, can be see-through' },
  { key: 'jpeg', name: 'JPEG', hint: 'Smaller picture, you choose the quality' },
  { key: 'svg', name: 'SVG', hint: 'Scales to any size, opens in design tools' },
  { key: 'pdf', name: 'PDF', hint: 'One page the size of the map, as a picture' },
]

/** The media type of each file type. */
export const MIME: Record<ExportFormat, string> = { png: 'image/png', jpeg: 'image/jpeg', svg: 'image/svg+xml', pdf: 'application/pdf' }

/** Space kept around the map, in map units. */
const MARGIN = 24
/** The biggest picture a browser reliably draws: the longest side, and the number of pixels. */
const MAX_SIDE = 16000
const MAX_PIXELS = 100_000_000
const FONT_NAME = 'IBM Plex Sans'

/** The size of the exported picture, after the limits above have lowered the scale if the map is very large. */
export function exportSize(graph: CompiledGraph, scale: number): ExportSize {
  const mw = graph.width + MARGIN * 2
  const mh = graph.height + MARGIN * 2
  const s = Math.min(scale, MAX_SIDE / mw, MAX_SIDE / mh, Math.sqrt(MAX_PIXELS / (mw * mh)))
  return { w: Math.max(1, Math.round(mw * s)), h: Math.max(1, Math.round(mh * s)), scale: s }
}

const toBase64 = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

let fontCss: Promise<string> | undefined

/**
 * The page's IBM Plex Sans as @font-face rules with the font files inlined, so a saved SVG, and a picture drawn from one, use the same letters as the page.
 * The file is read from the page's own stylesheets. If that fails, the map is drawn in a system font instead.
 */
function embeddedFonts(): Promise<string> {
  fontCss ??= (async () => {
    const rules: CSSFontFaceRule[] = []
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const r of Array.from(sheet.cssRules)) if (r instanceof CSSFontFaceRule && /plex/i.test(r.style.getPropertyValue('font-family'))) rules.push(r)
      } catch {
        // A stylesheet from another site cannot be read.
      }
    }
    const out: string[] = []
    for (const r of rules) {
      // Only the Latin letters: the map's text is English, and the other alphabets would make the file much bigger.
      const range = r.style.getPropertyValue('unicode-range')
      if (range && !/U\+0000/i.test(range)) continue
      const url = /url\(["']?([^"')]+)["']?\)/.exec(r.style.getPropertyValue('src'))?.[1]
      if (!url) continue
      try {
        const res = await fetch(new URL(url, document.baseURI))
        const type = /woff2/.test(url) ? 'font/woff2' : /woff/.test(url) ? 'font/woff' : 'font/ttf'
        out.push(`@font-face{font-family:'${FONT_NAME}';font-weight:${r.style.getPropertyValue('font-weight') || 400};font-style:normal;src:url(data:${type};base64,${toBase64(new Uint8Array(await res.arrayBuffer()))})}`)
      } catch {
        // That weight is left out.
      }
    }
    return out.join('')
  })()
  return fontCss
}

/** A standalone SVG of the map: a margin around it, an optional white background, and the font inside the file. */
export async function buildSvg(graph: CompiledGraph, registry: Registry, opts: { transparent: boolean }): Promise<string> {
  const raw = renderRoadmapSvg(graph, registry)
  const ox = (graph.originX ?? 0) - MARGIN
  const oy = (graph.originY ?? 0) - MARGIN
  const w = graph.width + MARGIN * 2
  const h = graph.height + MARGIN * 2
  const fonts = await embeddedFonts()
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ox} ${oy} ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Roadmap graph" font-family="'${FONT_NAME}', system-ui, sans-serif">`
  const body = raw
    .replace(/^<svg[^>]*>/, '')
    // Inside a saved file there is no page font variable, so the text names the font directly.
    .replaceAll("var(--font-plex, 'IBM Plex Sans')", `'${FONT_NAME}'`)
    .replaceAll(' tabindex="0"', '')
    .replaceAll(' role="button"', '')
  const bg = opts.transparent ? '' : `<rect x="${ox}" y="${oy}" width="${w}" height="${h}" fill="#ffffff"/>`
  return `<?xml version="1.0" encoding="UTF-8"?>${head}${fonts ? `<defs><style>${fonts}</style></defs>` : ''}${bg}${body}`
}

const canvasBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The browser could not make the picture. The map may be too large; try a lower scale.'))), type, quality))

/** Draws the SVG on a canvas at the exported size. JPEG and PDF always get a white background. */
async function rasterize(svg: string, size: Size, transparent: boolean): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(new Blob([svg], { type: MIME.svg }))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = size.w
    canvas.height = size.h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('The browser could not make the picture.')
    if (!transparent) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, size.w, size.h)
    }
    ctx.drawImage(img, 0, 0, size.w, size.h)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

const ascii = (s: string) => new TextEncoder().encode(s)

/** A one page PDF holding a JPEG picture. The page is the size of the map (96 pixels to the inch), within the 200 inch limit PDF viewers allow. */
export function pdfWithJpeg(jpeg: Uint8Array, px: Size): Blob {
  const k = Math.min(0.75, 14400 / Math.max(px.w, px.h))
  const pw = +(px.w * k).toFixed(2)
  const ph = +(px.h * k).toFixed(2)
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const push = (b: Uint8Array) => {
    parts.push(b)
    length += b.length
  }
  const obj = (n: number, dict: string, stream?: Uint8Array) => {
    offsets[n] = length
    push(ascii(`${n} 0 obj\n<<${dict}${stream ? `/Length ${stream.length}` : ''}>>\n`))
    if (stream) {
      push(ascii('stream\n'))
      push(stream)
      push(ascii('\nendstream\n'))
    }
    push(ascii('endobj\n'))
  }
  push(ascii('%PDF-1.4\n'))
  obj(1, '/Type/Catalog/Pages 2 0 R')
  obj(2, '/Type/Pages/Kids[3 0 R]/Count 1')
  obj(3, `/Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R`)
  obj(4, `/Type/XObject/Subtype/Image/Width ${px.w}/Height ${px.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, jpeg)
  obj(5, '', ascii(content))
  const xref = length
  push(ascii(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`))
  return new Blob(parts as BlobPart[], { type: MIME.pdf })
}

/** Makes the file for the chosen format. */
export async function buildExport(graph: CompiledGraph, registry: Registry, o: ExportOptions): Promise<Blob> {
  const transparent = o.transparent && (o.format === 'png' || o.format === 'svg')
  const svg = await buildSvg(graph, registry, { transparent })
  if (o.format === 'svg') return new Blob([svg], { type: MIME.svg })
  const size = exportSize(graph, o.scale)
  const canvas = await rasterize(svg, size, transparent)
  if (o.format === 'png') return canvasBlob(canvas, MIME.png)
  const jpeg = await canvasBlob(canvas, MIME.jpeg, o.quality)
  return o.format === 'jpeg' ? jpeg : pdfWithJpeg(new Uint8Array(await jpeg.arrayBuffer()), size)
}

/** Saves a file through the browser's download. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Browsers only let a page copy PNG pictures and text, so JPEG and PDF can be downloaded but not copied. */
export const canCopy = (format: ExportFormat) => format === 'png' || format === 'svg'

/** Puts the map on the clipboard: a PNG picture, or the SVG as text. */
export async function copyExport(graph: CompiledGraph, registry: Registry, o: ExportOptions): Promise<void> {
  if (!navigator.clipboard) throw new Error('Copying needs a secure page (https or localhost). Download the file instead.')
  const blob = buildExport(graph, registry, o)
  if (o.format === 'svg') await navigator.clipboard.writeText(await (await blob).text())
  // The picture is handed over as a promise so the browser still counts the click while the map is drawn.
  else await navigator.clipboard.write([new ClipboardItem({ [MIME.png]: blob })])
}

/** A file name from a title: "CSE roadmap, 2027" becomes "cse-roadmap-2027.png". */
export function exportName(title: string, format: ExportFormat): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'roadmap'
  return `${slug}.${format === 'jpeg' ? 'jpg' : format}`
}
