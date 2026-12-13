import { Checkbox, Input, Stack, Text } from '@chakra-ui/react'
import { audienceLabel, withClause, type ClauseOp, type ConditionClauseT } from '@purratrix/graph-core'
import { useRegistry } from '../RegistryContext'
import { SelectField } from './SelectField'

type Mode = 'all' | ClauseOp

/**
 * Who a step is for. For each question about the applicant (such as residency) the author picks everyone, only some answers, or everyone except some.
 * Several answers can be ticked. The words readers see are made from this, so they are never typed twice.
 */
export function AudienceField({ condition, onChange }: { condition: ConditionClauseT[]; onChange: (condition: ConditionClauseT[]) => void }) {
  const attributes = useRegistry().attributes ?? {}
  const label = audienceLabel(condition, attributes)
  return (
    <Stack gap="2">
      <Text fontSize="sm" fontWeight="semibold">Who needs this step?</Text>
      {Object.keys(attributes).length === 0 && (
        <Text fontSize="sm" color="fg.muted">Everyone. To make a step for some people only, define attributes under Admin, Attributes.</Text>
      )}
      {Object.entries(attributes).map(([key, facet]) => {
        const clause = condition.find((c) => c.facet === key)
        const mode: Mode = clause?.op ?? 'all'
        const picked = clause?.values ?? []
        if (facet.kind === 'number') {
          // A number question (a GPA): everyone, or only those under or at/above a limit.
          const limit = picked[0] ?? ''
          return (
            <Stack key={key} gap="2">
              <SelectField
                label={facet.name}
                value={mode}
                onChange={(v) => (v === 'all' ? set(undefined, []) : set(v as ClauseOp, [limit || '3.5']))}
                options={[['all', 'Everyone'], ['lt', 'Only below a limit'], ['gte', 'Only at or above a limit']]}
              />
              {mode !== 'all' && (
                <Input size="sm" type="number" step="any" min={facet.min} max={facet.max} aria-label={`${facet.name} limit`} value={limit} onChange={(e) => set(mode, [e.target.value])} />
              )}
            </Stack>
          )
        }
        const set = (op: ClauseOp | undefined, values: string[]) => onChange(withClause(condition, key, op, values))
        return (
          <Stack key={key} gap="2">
            <SelectField
              label={facet.name}
              value={mode}
              onChange={(v) => {
                const next = v as Mode
                // Switching to a filter starts with the first answer ticked, so the step is never left "only" nobody.
                set(next === 'all' ? undefined : next, next === 'all' ? [] : picked.length ? picked : [Object.keys(facet.values)[0]!])
              }}
              options={[['all', 'Everyone'], ['is', 'Only these'], ['isNot', 'Everyone except these']]}
            />
            {mode !== 'all' && (
              <Stack gap="1.5" pl="1">
                {Object.entries(facet.values).map(([value, text]) => (
                  <Checkbox.Root
                    key={value}
                    checked={picked.includes(value)}
                    onCheckedChange={(e) => {
                      const next = e.checked ? [...picked, value] : picked.filter((v) => v !== value)
                      // Unticking the last answer goes back to everyone.
                      set(next.length ? mode : undefined, next)
                    }}
                  >
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label fontSize="sm">{text} {facet.noun}</Checkbox.Label>
                  </Checkbox.Root>
                ))}
              </Stack>
            )}
          </Stack>
        )
      })}
      <Text fontSize="xs" color="fg.muted">{label ? `Readers see: ${label}.` : 'Shown to everyone, with no condition.'}</Text>
    </Stack>
  )
}
