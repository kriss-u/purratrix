import { Box, Button, Checkbox, Dialog, Field, Flex, Input, NativeSelect, Portal, Stack, Text } from '@chakra-ui/react'
import { ruleDate, SEASONS, type DeadlineRuleT, type SeasonT } from '@purratrix/graph-core'
import { keyFrom, MONTHS, niceDate, SEASON_NAMES, YEAR_OFFSETS } from './format'
import type { Draft, LevelRow } from './types'

type Props = {
  draft: Draft | null
  setDraft: (d: Draft | null) => void
  level: LevelRow | undefined
  yearOk: boolean
  yearNumber: number
  error: string | null
  saving: boolean
  patchRule: (season: SeasonT, patch: Partial<DeadlineRuleT> | null) => void
  onSubmit: () => void
}

/** The dialog for adding a deadline or changing when it falls in each season. */
export function DeadlineDialog({ draft, setDraft, level, yearOk, yearNumber, error, saving, patchRule, onSubmit }: Props) {
  return (
    <Dialog.Root open={draft !== null} onOpenChange={(e) => !e.open && setDraft(null)}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content
            as="form"
            maxW="640px"
            onSubmit={(e: React.FormEvent) => {
              e.preventDefault()
              onSubmit()
            }}
          >
            <Dialog.Header>
              <Dialog.Title>{draft?.isNew ? `Add a deadline for ${level?.name}` : `${draft?.name}, ${level?.name}`}</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              {draft && (
                <Stack gap="5">
                  <Field.Root required>
                    <Field.Label>Name</Field.Label>
                    <Input
                      value={draft.name}
                      placeholder="Priority deadline"
                      onChange={(e) => setDraft({ ...draft, name: e.target.value, key: draft.isNew ? keyFrom(e.target.value) : draft.key })}
                      borderColor="gray.400"
                    />
                    <Field.HelperText fontSize="xs">
                      {draft.isNew ? (draft.key ? `Saved as “${draft.key}”. It cannot be changed later.` : 'Shown to editors and on the Term dialog.') : 'The name is the same for every degree level. Untick every season to remove this deadline from this level.'}
                    </Field.HelperText>
                  </Field.Root>
                  <Stack gap="3">
                    <Text fontSize="sm" fontWeight="medium">When it falls for {level?.name}</Text>
                    {SEASONS.map((s) => (
                      <SeasonRule key={s} season={s} rule={draft.rules[s]} yearOk={yearOk} yearNumber={yearNumber} patchRule={patchRule} />
                    ))}
                  </Stack>
                  {error && <Text role="alert" color="fg.error" fontSize="sm">{error}</Text>}
                </Stack>
              )}
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="outline" type="button" onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" loading={saving} disabled={!draft?.name.trim() || !draft?.key || (draft.isNew && Object.keys(draft.rules).length === 0)}>Save</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

/** One season's checkbox, and when ticked the month, day and year the deadline falls on. */
function SeasonRule({ season: s, rule, yearOk, yearNumber, patchRule }: { season: SeasonT; rule: DeadlineRuleT | undefined; yearOk: boolean; yearNumber: number; patchRule: Props['patchRule'] }) {
  return (
    <Box borderWidth="1px" borderColor="gray.200" borderRadius="md" p="3">
      <Checkbox.Root checked={!!rule} onCheckedChange={(e) => patchRule(s, e.checked ? {} : null)}>
        <Checkbox.HiddenInput />
        <Checkbox.Control />
        <Checkbox.Label fontWeight="medium">{SEASON_NAMES[s]} term</Checkbox.Label>
      </Checkbox.Root>
      {rule && (
        <>
          <Flex gap="2" mt="3" wrap="wrap">
            <NativeSelect.Root w="150px">
              <NativeSelect.Field value={rule.month} onChange={(e) => patchRule(s, { month: Number(e.target.value) })} aria-label={`${SEASON_NAMES[s]} month`}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
            <Input w="80px" type="number" min={1} max={31} value={rule.day} onChange={(e) => patchRule(s, { day: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} aria-label={`${SEASON_NAMES[s]} day`} />
            <NativeSelect.Root flex="1" minW="200px">
              <NativeSelect.Field value={rule.yearOffset} onChange={(e) => patchRule(s, { yearOffset: Number(e.target.value) })} aria-label={`${SEASON_NAMES[s]} year`}>
                {YEAR_OFFSETS.map(([o, label]) => (
                  <option key={o} value={o}>in {label}</option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Flex>
          {yearOk && (
            <Text fontSize="xs" color="gray.600" mt="2">
              For {SEASON_NAMES[s]} {yearNumber}: {niceDate(ruleDate(rule, { season: s, year: yearNumber }))}
            </Text>
          )}
        </>
      )}
    </Box>
  )
}
