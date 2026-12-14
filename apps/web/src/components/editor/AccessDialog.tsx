'use client'

import { Button, Dialog, Portal, Stack, Text } from '@chakra-ui/react'
import { useMutation } from '@apollo/client/react'
import type { ConditionClauseT, Registry } from '@purratrix/graph-core'
import { useEffect, useState } from 'react'
import { graphql } from '@/gql'
import { toAccess, trustedAttributes, type AccessMode, type RoadmapAccess } from '@/lib/access'
import { AudienceField } from './inspector/AudienceField'
import { SelectField } from './inspector/SelectField'

const SetAccessMutation = graphql(`
  mutation SetRoadmapAccess($roadmapId: PublicID!, $access: String!, $condition: JSON) {
    setRoadmapAccess(roadmapId: $roadmapId, access: $access, condition: $condition) {
      access
      accessCondition
    }
  }
`)

const MODES: [AccessMode, string][] = [
  ['public', 'Everyone, including people who are not signed in'],
  ['signedIn', 'Anyone who is signed in'],
  ['cohorts', 'Only some people'],
]

/**
 * Who can open the roadmap. Only attributes an admin or the sign-in sets are offered for "only some people", since anyone could give themselves the
 * answer to a question they answer about themselves. It takes effect at once, published or not.
 */
export function AccessDialog({ open, onClose, roadmapId, registry, value, onChange }: {
  open: boolean
  onClose: () => void
  roadmapId: string
  registry: Registry
  value: RoadmapAccess
  onChange: (value: RoadmapAccess) => void
}) {
  const [save, saving] = useMutation(SetAccessMutation)
  const [mode, setMode] = useState<AccessMode>(value.access)
  const [condition, setCondition] = useState<ConditionClauseT[]>(value.condition)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setMode(value.access)
    setCondition(value.condition)
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when the dialog opens
  }, [open])
  const trusted = trustedAttributes(registry.attributes ?? {})
  const canSave = mode !== 'cohorts' || condition.length > 0

  return (
    <Dialog.Root open={open} onOpenChange={(e) => !e.open && onClose()}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Who can open this roadmap?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="4">
                <SelectField label="Open to" value={mode} onChange={(v) => setMode(v as AccessMode)} options={MODES} />
                {mode === 'cohorts' && (
                  <AudienceField
                    condition={condition}
                    onChange={setCondition}
                    attributes={trusted}
                    heading="People who match all of these"
                    emptyText="No attribute can do this yet. Under Admin, Attributes, make one that an admin or the sign-in sets, such as a department from directory groups."
                    summary={(label) => (label ? `Open to: ${label}. Editors and admins can always open it.` : 'Choose at least one group of people.')}
                  />
                )}
                <Text fontSize="sm" color="fg.muted">
                  {mode === 'public'
                    ? 'Anyone with the link can read it, and it is listed on the home page.'
                    : 'Everyone else sees no trace of it: it is left off the home page, and its link shows a page that does not exist.'}
                </Text>
                {error && <Text role="alert" fontSize="sm" color="fg.error">{error}</Text>}
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button
                loading={saving.loading}
                disabled={!canSave}
                onClick={async () => {
                  setError(null)
                  try {
                    const { data } = await save({ variables: { roadmapId, access: mode, condition: mode === 'cohorts' ? condition : [] } })
                    if (data) onChange(toAccess(data.setRoadmapAccess.access, data.setRoadmapAccess.accessCondition))
                    onClose()
                  } catch (e) {
                    setError(e instanceof Error ? e.message : 'Could not save. Try again.')
                  }
                }}
              >
                Save
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
