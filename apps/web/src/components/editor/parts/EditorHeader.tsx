import { Box, Button, Flex, Text } from '@chakra-ui/react'
import NextLink from 'next/link'
import { Logo } from '../../Logo'
import { STATUS_TEXT } from '../editorConstants'
import type { Banner, SaveStatus } from '../editorTypes'
import { BackIcon } from '../icons'

/** What the `EditorHeader` takes. */
export type EditorHeaderProps = {
  /** Whether a bucket is being edited. */
  isBucket: boolean
  /** Where saving stands. */
  status: SaveStatus
  /** Whether a version is published. */
  published: boolean
  /** Whether publishing is under way. */
  publishing: boolean
  /** Opens the draft preview. */
  onPreview: () => void
  /** Opens the export dialog. */
  onExport: () => void
  /** Opens the authoring assistant; left out where there is none. */
  onAssistant?: () => void
  /** Whether there is anything to export. */
  canExport: boolean
  /** Asks to discard the draft. */
  onDiscard: () => void
  /** Publishes. */
  onPublish: () => void
}

/** The bar across the top: back link, save status, and the Preview, Discard draft and Publish buttons. */
export function EditorHeader({ isBucket, status, published, publishing, onPreview, onExport, canExport, onDiscard, onAssistant, onPublish }: EditorHeaderProps) {
  return (
    <Flex h="56px" px="4" gap="3" align="center" borderBottomWidth="1px" borderColor="border.muted" flexShrink={0}>
      <Logo href="/admin" compact />
      <Button asChild size="sm" variant="ghost">
        <NextLink href={isBucket ? '/admin/buckets' : '/admin'}>
          <BackIcon />
          {isBucket ? 'Shared nodes' : 'Roadmaps'}
        </NextLink>
      </Button>
      <Box flex="1" />
      <Text fontSize="sm" color={status === 'conflict' || status === 'error' || status === 'invalid' ? 'fg.error' : 'fg.muted'} aria-live="polite">
        {STATUS_TEXT[status]}
      </Text>
      {onAssistant && (
        <Button size="sm" variant="outline" onClick={onAssistant} disabled={status === 'conflict'} title="Draft this roadmap from documents and web pages">
          Assistant
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={onExport} disabled={!canExport} title={canExport ? 'Download or copy the map as PNG, JPEG, SVG or PDF' : 'Fix the empty or invalid fields first'}>
        Export
      </Button>
      {!isBucket && (
        <Button size="sm" variant="outline" onClick={onPreview} disabled={status === 'conflict'}>
          Preview
        </Button>
      )}
      {published && (
        <Button size="sm" variant="ghost" onClick={onDiscard} disabled={status === 'conflict'} title="Throw away your changes and go back to the published version">
          Discard draft
        </Button>
      )}
      <Button size="sm" loading={publishing} onClick={onPublish} disabled={status === 'conflict'}>
        Publish
      </Button>
    </Flex>
  )
}

/** The one-line message under the header after publishing, renaming or a failure. */
export function EditorBanner({ banner }: { banner: Banner }) {
  const ok = banner.tone === 'ok'
  return (
    <Flex role="status" px="4" py="2" gap="2" fontSize="sm" borderBottomWidth="1px" borderColor={ok ? 'border.muted' : 'border.error'} bg={ok ? 'bg.muted' : 'bg.error'} color={ok ? 'fg' : 'fg.error'}>
      <Box as="span" aria-hidden fontWeight="bold">{ok ? '✓' : '!'}</Box>
      {banner.text}
    </Flex>
  )
}
