/**
 * Reading text out of PDF, Word, HTML and plain-text sources, page by page, with size limits. The file type is decided from the bytes, not trusted
 * from the name.
 *
 * @module
 */

import { convert } from 'html-to-text'
import mammoth from 'mammoth'

/** Why a source could not be read, as codes the API passes on. */
export type SourceErrorCode = 'SOURCE_UNSUPPORTED' | 'SOURCE_NO_TEXT' | 'SOURCE_TOO_BIG' | 'SOURCE_UNREADABLE' | 'SOURCE_FETCH_REFUSED' | 'SOURCE_FETCH_FAILED'
/** A source that could not be read, as a code (see `SourceErrorCode`). */
export class SourceError extends Error {
  /** Why. */
  code: SourceErrorCode
  constructor(code: SourceErrorCode) {
    super(code)
    this.code = code
  }
}

/** The largest file or page read: 20 MB. */
export const MAX_SOURCE_BYTES = 20 * 1024 * 1024
/** Text past this is not kept: a source this long would not fit a model's context anyway. */
export const MAX_SOURCE_CHARS = 2_000_000
const MAX_PDF_PAGES = 500

/** What a source is read as, decided from its first bytes, its type and its name (see `sniff`). */
export type SourceKind = 'pdf' | 'docx' | 'html' | 'text'

/**
 * What a source is, from its first bytes where it says, else from its declared type and name. A declared type alone never makes a file a PDF or a Word
 * file, so a mislabelled upload is read as what it is.
 */
export function sniff(bytes: Uint8Array, contentType: string, name: string): SourceKind | null {
  const head = Buffer.from(bytes.subarray(0, 8)).toString('latin1')
  if (head.startsWith('%PDF-')) return 'pdf'
  if (head.startsWith('PK\u0003\u0004')) return /\.docx$/i.test(name) || /wordprocessingml/.test(contentType) ? 'docx' : null
  const type = contentType.split(';')[0]!.trim().toLowerCase()
  if (type === 'text/html' || type === 'application/xhtml+xml' || /\.x?html?$/i.test(name)) return 'html'
  if (type.startsWith('text/') || /\.(txt|md|markdown)$/i.test(name)) return 'text'
  return null
}

const tidy = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

/** Text a page (one page for anything that has none), cleaned of control characters and capped at MAX_SOURCE_CHARS in all. */
export async function extractText(bytes: Uint8Array, contentType: string, name: string): Promise<string[]> {
  if (bytes.byteLength > MAX_SOURCE_BYTES) throw new SourceError('SOURCE_TOO_BIG')
  const kind = sniff(bytes, contentType, name)
  if (!kind) throw new SourceError('SOURCE_UNSUPPORTED')
  let pages: string[]
  try {
    if (kind === 'pdf') pages = await pdfPages(bytes)
    else if (kind === 'docx') pages = [(await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value]
    else {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      pages = [kind === 'html' ? convert(text, { wordwrap: false, selectors: [{ selector: 'script', format: 'skip' }, { selector: 'style', format: 'skip' }, { selector: 'img', format: 'skip' }, { selector: 'a', options: { ignoreHref: true } }, { selector: 'nav', format: 'skip' }, { selector: 'footer', format: 'skip' }] }) : text]
    }
  } catch (e) {
    if (e instanceof SourceError) throw e
    throw new SourceError('SOURCE_UNREADABLE')
  }
  let left = MAX_SOURCE_CHARS
  const kept = pages.map(tidy).map((p) => {
    const t = p.slice(0, Math.max(0, left))
    left -= t.length
    return t
  })
  // A PDF of scanned pages has no text layer; reading it would need OCR, which is not done here.
  if (kept.join('').trim().length === 0) throw new SourceError('SOURCE_NO_TEXT')
  return kept
}

async function pdfPages(bytes: Uint8Array): Promise<string[]> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // No fonts loaded and no forms run: only the text is wanted, and the file is untrusted.
  const task = getDocument({ data: new Uint8Array(bytes), disableFontFace: true, useSystemFonts: false, enableXfa: false, verbosity: 0 })
  try {
    const doc = await task.promise
    const pages: string[] = []
    for (let i = 1; i <= Math.min(doc.numPages, MAX_PDF_PAGES); i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      pages.push(content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : '') : '')).join(''))
      page.cleanup()
    }
    return pages
  } finally {
    await task.destroy()
  }
}
