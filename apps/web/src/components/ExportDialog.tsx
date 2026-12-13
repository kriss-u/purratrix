'use client'

import { Box, Button, Checkbox, Dialog, Field, Flex, NativeSelect, Portal, RadioGroup, Stack, Text } from '@chakra-ui/react'
import type { CompiledGraph, Registry } from '@purratrix/graph-core'
import { useEffect, useMemo, useState } from 'react'
import { FORMATS, buildExport, canCopy, copyExport, downloadBlob, exportName, exportSize, type ExportFormat, type ExportOptions } from '@/lib/exportMap'

const SCALES = [1, 2, 3, 4]

/**
 * Saves the map as a PNG, JPEG, SVG or PDF, or copies it to the clipboard (PNG as a picture, SVG as text). The graph is read when the dialog opens,
 * so the editor only compiles it when someone asks. `container` is where the dialog is drawn, for when the page is in full screen.
 */
export function ExportDialog({ open, onClose, getGraph, registry, title, container }: {
  open: boolean
  onClose: () => void
  getGraph: () => CompiledGraph
  registry: Registry
  title: string
  container?: React.RefObject<HTMLElement | null>
}) {
  const [format, setFormat] = useState<ExportFormat>('png')
  const [quality, setQuality] = useState(0.92)
  const [scale, setScale] = useState(2)
  const [transparent, setTransparent] = useState(false)
  const [busy, setBusy] = useState<'download' | 'copy' | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  // Compiled each time the dialog opens, so the picture is of the map as it is now.
  const [problem, graph] = useMemo((): [string | null, CompiledGraph | null] => {
    if (!open) return [null, null]
    try {
      return [null, getGraph()]
    } catch {
      return ['The map has fields that are empty or invalid, so it cannot be exported yet.', null]
    }
  }, [open, getGraph])
  useEffect(() => setMessage(null), [open, format])

  const opts: ExportOptions = { format, quality, scale, transparent }
  const raster = format !== 'svg'
  const size = graph && raster ? exportSize(graph, scale) : null
  const lowered = size && graph && size.scale < scale - 0.001

  const run = async (kind: 'download' | 'copy') => {
    if (!graph) return
    setBusy(kind)
    setMessage(null)
    try {
      if (kind === 'copy') {
        await copyExport(graph, registry, opts)
        setMessage({ ok: true, text: format === 'svg' ? 'Copied the SVG text.' : 'Copied the picture.' })
      } else {
        downloadBlob(await buildExport(graph, registry, opts), exportName(title, format))
        setMessage({ ok: true, text: 'Saved to your downloads.' })
      }
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Could not export the map.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && onClose()} size="md">
      <Portal container={container}>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Export the map</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="5">
                <RadioGroup.Root value={format} onValueChange={(e) => setFormat(e.value as ExportFormat)}>
                  <Text fontSize="sm" fontWeight="semibold" mb="2">Format</Text>
                  <Stack gap="2">
                    {FORMATS.map((f) => (
                      <RadioGroup.Item key={f.key} value={f.key}>
                        <RadioGroup.ItemHiddenInput />
                        <RadioGroup.ItemIndicator />
                        <RadioGroup.ItemText>
                          {f.name} <Text as="span" fontSize="xs" color="fg.muted">{f.hint}</Text>
                        </RadioGroup.ItemText>
                      </RadioGroup.Item>
                    ))}
                  </Stack>
                </RadioGroup.Root>

                {(format === 'jpeg' || format === 'pdf') && (
                  <Field.Root>
                    <Flex justify="space-between" w="full">
                      <Field.Label fontSize="sm" fontWeight="semibold">{format === 'pdf' ? 'Picture quality' : 'JPEG quality'}</Field.Label>
                      <Text fontSize="sm">{Math.round(quality * 100)}%</Text>
                    </Flex>
                    <input type="range" min={10} max={100} step={1} value={Math.round(quality * 100)} onChange={(e) => setQuality(Number(e.target.value) / 100)} aria-label="Quality" style={{ width: '100%' }} />
                    <Field.HelperText fontSize="xs">Higher is sharper and makes a bigger file. 90 or more is hard to tell from the original.</Field.HelperText>
                  </Field.Root>
                )}

                {raster && (
                  <Field.Root>
                    <Field.Label fontSize="sm" fontWeight="semibold">Size</Field.Label>
                    <NativeSelect.Root>
                      <NativeSelect.Field value={scale} onChange={(e) => setScale(Number(e.target.value))}>
                        {SCALES.map((s) => (
                          <option key={s} value={s}>{s}x{s === 1 ? ' (as drawn on screen)' : s === 2 ? ' (sharp on most screens)' : ''}</option>
                        ))}
                      </NativeSelect.Field>
                      <NativeSelect.Indicator />
                    </NativeSelect.Root>
                    <Field.HelperText fontSize="xs">
                      {size ? `${size.w} × ${size.h} pixels.` : ''}{lowered ? ' Lowered to the most the browser can draw.' : ''}
                    </Field.HelperText>
                  </Field.Root>
                )}

                {(format === 'png' || format === 'svg') && (
                  <Checkbox.Root checked={transparent} onCheckedChange={(e) => setTransparent(!!e.checked)}>
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label fontSize="sm">Transparent background</Checkbox.Label>
                  </Checkbox.Root>
                )}

                {format === 'pdf' && <Text fontSize="xs" color="fg.muted">The PDF holds the map as a picture, so text cannot be selected. Use SVG for something that stays sharp at any size.</Text>}
                {!canCopy(format) && <Text fontSize="xs" color="fg.muted">Browsers can only copy PNG pictures and text, so {format === 'pdf' ? 'a PDF' : 'a JPEG'} can be downloaded but not copied.</Text>}
                {problem && <Text role="alert" fontSize="sm" color="fg.error">{problem}</Text>}
                {message && <Box role={message.ok ? 'status' : 'alert'}><Text fontSize="sm" color={message.ok ? 'fg' : 'fg.error'}>{message.text}</Text></Box>}
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="ghost" onClick={onClose}>Close</Button>
              <Button variant="outline" onClick={() => void run('copy')} loading={busy === 'copy'} disabled={!graph || !!busy || !canCopy(format)} title={canCopy(format) ? undefined : 'This format cannot be copied'}>
                {format === 'svg' ? 'Copy SVG text' : 'Copy to clipboard'}
              </Button>
              <Button onClick={() => void run('download')} loading={busy === 'download'} disabled={!graph || !!busy}>Download</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
