'use client'

import { Box, Button, Field, Flex, Text, Textarea } from '@chakra-ui/react'
import { Markdown as MarkdownStorage } from '@tiptap/markdown'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { markdownCss } from '../Markdown'

/** Three bullets, each with a line of text beside it. */
function BulletListIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {[3.5, 8, 12.5].map((y) => (
        <g key={y}>
          <circle cx="2.5" cy={y} r="1.3" fill="currentColor" />
          <line x1="6" y1={y} x2="14.5" y2={y} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}

/** Three numbers, each with a line of text beside it. The digits are drawn as paths so they do not depend on a font. */
function NumberedListIcon() {
  const digits = ['M1.6 1.8 L2.8 1 L2.8 4.8', 'M1.5 1.9 Q1.6 1 2.5 1 Q3.5 1 3.5 1.9 Q3.5 2.6 1.5 4.8 L3.7 4.8', 'M1.6 1 L3.5 1 L2.4 2.5 Q3.8 2.5 3.8 3.5 Q3.8 4.9 2.4 4.9 Q1.8 4.9 1.5 4.5']
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      {[0.5, 5.5, 10.5].map((y, i) => (
        <g key={y}>
          <path d={digits[i]} transform={`translate(0 ${y})`} fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="6" y1={y + 3} x2="14.5" y2={y + 3} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}

type Edit = { text: string; select?: [number, number] }
/** Wraps the selection, or a placeholder when nothing is selected, and selects what was wrapped so typing replaces it. */
const wrap = (before: string, after: string, placeholder: string) => (sel: string): Edit => {
  const inner = sel || placeholder
  return { text: before + inner + after, select: [before.length, before.length + inner.length] }
}
/** Makes every selected line a heading of the given level, replacing a heading it already has. */
const heading = (level: number) => (sel: string): Edit => ({ text: (sel || 'Heading').split('\n').map((l) => '#'.repeat(level) + ' ' + l.replace(/^#{1,6}\s+/, '')).join('\n') })
/** Puts a marker at the start of every selected line. */
const list = (marker: (i: number) => string) => (sel: string): Edit => ({ text: (sel || 'Item').split('\n').map((l, i) => marker(i) + l).join('\n') })
const link = (sel: string): Edit => ({ text: `[${sel || 'link text'}](https://)`, select: [sel ? sel.length + 3 : 11, sel ? sel.length + 11 : 19] })

/** The same buttons as the visual toolbar, for editing the raw markdown. */
const MARKDOWN_EDITS: Record<string, (sel: string) => Edit> = {
  bold: wrap('**', '**', 'bold text'),
  italic: wrap('_', '_', 'italic text'),
  h1: heading(1),
  h2: heading(2),
  h3: heading(3),
  bullet: list(() => '- '),
  ordered: list((i) => `${i + 1}. `),
  link,
}

/**
 * A rich text editor that edits the text the way readers will see it: headings, bold, lists and links appear as they
 * are typed. What it saves is plain markdown, so nothing else needs to change.
 */
export function MarkdownEditor({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  // Visual edits the formatted text; Markdown edits the text the visual editor saves.
  const [mode, setMode] = useState<'visual' | 'markdown'>('visual')
  const raw = useRef<HTMLTextAreaElement>(null)
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit.configure({ underline: false, link: { openOnClick: false, autolink: true } }), MarkdownStorage],
    content: value,
    contentType: 'markdown',
    onUpdate: ({ editor: e }) => onChange(e.getMarkdown()),
  })

  // The text changed from outside the visual editor (typed as markdown, or another step was selected): load it, unless it is what the editor already has.
  useEffect(() => {
    if (editor && mode === 'visual' && value !== editor.getMarkdown()) editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
  }, [editor, value, mode])

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: !!e?.isActive('bold'),
      italic: !!e?.isActive('italic'),
      h1: !!e?.isActive('heading', { level: 1 }),
      h2: !!e?.isActive('heading', { level: 2 }),
      h3: !!e?.isActive('heading', { level: 3 }),
      bullet: !!e?.isActive('bulletList'),
      ordered: !!e?.isActive('orderedList'),
      link: !!e?.isActive('link'),
      empty: !!e?.isEmpty,
    }),
  })

  const setLink = () => {
    if (!editor) return
    const previous = editor.getAttributes('link').href as string | undefined
    const url = window.prompt('Link address', previous ?? 'https://')
    if (url === null) return
    if (url.trim() === '' || url.trim() === 'https://') editor.chain().focus().extendMarkRange('link').unsetLink().run()
    else editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run()
  }

  /** Applies a button to the raw text: around the selection in the box. */
  const applyRaw = (key: string) => {
    const el = raw.current
    const edit = MARKDOWN_EDITS[key]
    if (!el || !edit) return
    let start = el.selectionStart
    let end = el.selectionEnd
    // Headings and lists work on whole lines, so the lines the selection touches are used.
    if (['h1', 'h2', 'h3', 'bullet', 'ordered'].includes(key)) {
      start = value.lastIndexOf('\n', start - 1) + 1
      const next = value.indexOf('\n', end)
      end = next === -1 ? value.length : next
    }
    const out = edit(value.slice(start, end))
    onChange(value.slice(0, start) + out.text + value.slice(end))
    requestAnimationFrame(() => {
      el.focus()
      const [a, b] = out.select ?? [out.text.length, out.text.length]
      el.setSelectionRange(start + a, start + b)
    })
  }

  const tools: { key: string; label: ReactNode; title: string; on: boolean; run: () => void; style?: Record<string, string> }[] = editor
    ? [
        { key: 'bold', label: 'B', title: 'Bold', on: !!state?.bold, run: () => editor.chain().focus().toggleBold().run(), style: { fontWeight: 'bold' } },
        { key: 'italic', label: 'I', title: 'Italic', on: !!state?.italic, run: () => editor.chain().focus().toggleItalic().run(), style: { fontStyle: 'italic' } },
        { key: 'h1', label: 'H1', title: 'Heading 1', on: !!state?.h1, run: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
        { key: 'h2', label: 'H2', title: 'Heading 2', on: !!state?.h2, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
        { key: 'h3', label: 'H3', title: 'Heading 3', on: !!state?.h3, run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
        { key: 'bullet', label: <BulletListIcon />, title: 'Bulleted list', on: !!state?.bullet, run: () => editor.chain().focus().toggleBulletList().run() },
        { key: 'ordered', label: <NumberedListIcon />, title: 'Numbered list', on: !!state?.ordered, run: () => editor.chain().focus().toggleOrderedList().run() },
        { key: 'link', label: 'Link', title: 'Link', on: !!state?.link, run: setLink },
      ]
    : []

  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Box w="full" borderWidth="1px" borderRadius="md" bg="white" _focusWithin={{ borderColor: 'border.inverted', boxShadow: '0 0 0 1px var(--chakra-colors-border-inverted)' }}>
        <Flex gap="1" p="1.5" wrap="wrap" align="center" borderBottomWidth="1px" role="toolbar" aria-label="Formatting">
          {tools.map((t) => (
            <Button
              key={t.key}
              size="2xs"
              variant={mode === 'visual' && t.on ? 'solid' : 'ghost'}
              title={t.title}
              aria-label={t.title}
              aria-pressed={mode === 'visual' ? t.on : undefined}
              style={t.style}
              // Keep the selection in the text when a button is pressed.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (mode === 'visual' ? t.run() : applyRaw(t.key))}
            >
              {t.label}
            </Button>
          ))}
          <Flex ml="auto" gap="0.5" p="0.5" bg="bg.muted" borderRadius="md" role="radiogroup" aria-label="Editing mode">
            {([['visual', 'Visual'], ['markdown', 'Markdown']] as const).map(([m, text]) => (
              <Button key={m} size="2xs" role="radio" aria-checked={mode === m} variant={mode === m ? 'solid' : 'ghost'} onClick={() => setMode(m)}>
                {text}
              </Button>
            ))}
          </Flex>
        </Flex>
        {mode === 'markdown' ? (
          <Textarea
            ref={raw}
            value={value}
            rows={10}
            border="0"
            resize="vertical"
            fontFamily="mono"
            fontSize="sm"
            _focusVisible={{ boxShadow: 'none', outline: 'none' }}
            placeholder="Write with markdown, for example **bold**, lists and [links](https://example.com)."
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
        <Box position="relative" px="3" py="2" minH="40" maxH="96" overflowY="auto" cursor="text" onClick={() => editor?.chain().focus().run()}>
          {state?.empty && (
            <Text position="absolute" top="2" left="3" fontSize="sm" color="fg.muted" pointerEvents="none">Click here and start writing.</Text>
          )}
          <Box
            fontSize="sm"
            color="gray.800"
            lineHeight="1.6"
            css={{ ...markdownCss, '& .tiptap': { outline: 'none', minHeight: '9rem' }, '& .tiptap > *:first-of-type': { marginTop: 0 }, '& .tiptap > *:last-child': { marginBottom: 0 } }}
          >
            <EditorContent editor={editor} />
          </Box>
        </Box>
        )}
      </Box>
      {hint && <Field.HelperText fontSize="xs">{hint}</Field.HelperText>}
    </Field.Root>
  )
}
