'use client'

import { useQuery } from '@apollo/client/react'
import { Box, Button, Flex, Text } from '@chakra-ui/react'
import { compileRoadmap, MARK_COLORS, type BucketInput, type ChangeMark, type Registry, type RoadmapDocT } from '@purratrix/graph-core'
import { useMemo } from 'react'
import { graphql } from '@/gql'
import { RoadmapViewer } from '../../RoadmapViewer'


const PreviewQuery = graphql(`
  query AssistantRunPreview($id: PublicID!) {
    assistantRunPreview(id: $id) {
      doc
      added
      changed
    }
  }
`)

/** What the `ProposalOverlay` takes. */
export type ProposalOverlayProps = {
  /** The assistant run's public id. */
  runId: string
  /** The run is still working: look for a newer working copy every second and a half. */
  live: boolean
  /** A draft run replaces the whole roadmap, so nothing is marked; a revision marks what it adds and changes. */
  replaces: boolean
  /** The node and connector types. */
  registry: Registry
  /** The date of each kind of deadline for the term, by key. */
  termDates?: Record<string, string>
  /** The published buckets the roadmap links to. */
  buckets?: Map<string, BucketInput>
  /** Takes the overlay away. */
  onHide: () => void
}

/**
 * The assistant's proposal drawn over the editor's canvas, read-only, with the same renderer as the public page. It covers the canvas, so the draft
 * can't be edited underneath while it is shown; the draft itself is never changed from here.
 */
export function ProposalOverlay({ runId, live, replaces, registry, termDates, buckets, onHide }: ProposalOverlayProps) {
  const { data, error } = useQuery(PreviewQuery, { variables: { id: runId }, pollInterval: live ? 1500 : 0, fetchPolicy: 'network-only' })
  const preview = data?.assistantRunPreview ?? null
  const doc = (preview?.doc ?? null) as RoadmapDocT | null
  const graph = useMemo(() => {
    if (!doc) return null
    try {
      return compileRoadmap(doc, { knownTypes: new Set(Object.keys(registry.nodes)), termDates, buckets, attributes: registry.attributes }).graph
    } catch {
      return null
    }
  }, [doc, registry, termDates, buckets])
  // Worked out by the API against the draft the run started from, the same way the review lists them.
  const marks = useMemo(() => {
    if (!preview || replaces) return undefined
    return new Map<string, ChangeMark>([...preview.added.map((id) => [id, 'added'] as const), ...preview.changed.map((id) => [id, 'changed'] as const)])
  }, [preview, replaces])
  const view = useMemo(() => (marks ? { marks } : undefined), [marks])

  return (
    <Box position="absolute" inset="0" zIndex="20" bg="bg" display="flex" flexDirection="column" data-testid="proposal-overlay">
      {/* The button comes first: the assistant's panel can cover the right of the canvas. */}
      <Flex px="3" py="2" gap="3" align="center" wrap="wrap" borderBottomWidth="1px" bg="bg.subtle">
        <Button size="xs" variant="outline" onClick={onHide}>
          Back to editing
        </Button>
        <Text fontSize="sm" fontWeight="semibold">
          Proposal{live ? ', updating as the assistant works' : ''}
        </Text>
        <Text fontSize="xs" color="fg.muted" flex="1">
          Read-only: editing is paused while it is shown, and your draft is unchanged until you apply.
          {!replaces && (
            <>
              {' '}
              <Text as="span" color={MARK_COLORS.added} fontWeight="semibold">
                Green
              </Text>{' '}
              is added,{' '}
              <Text as="span" color={MARK_COLORS.changed} fontWeight="semibold">
                dashed amber
              </Text>{' '}
              is changed; removals are listed in the panel.
            </>
          )}
        </Text>
      </Flex>
      <Box flex="1" minH="0">
        {graph ? (
          // The viewer needs a real height: the window less the editor's header and this bar.
          <RoadmapViewer graph={graph} registry={registry} view={view} height="calc(100dvh - 112px)" refit={graph.nodes.length} />
        ) : (
          <Text p="6" fontSize="sm" color={error ? 'fg.error' : 'fg.muted'}>
            {error ? 'The proposal could not be shown.' : live ? 'Waiting for the first change…' : 'Nothing to show.'}
          </Text>
        )}
      </Box>
    </Box>
  )
}
