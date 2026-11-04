import { Button, Field, Flex, Input } from '@chakra-ui/react'
import { longDate } from './dates'

/** A date field: the browser's calendar picker plus one-click shortcuts and a clear button. */
export function DateField({ label, value, onChange, shortcuts, hint }: { label: string; value: string; onChange: (v: string) => void; shortcuts: [string, () => string][]; hint?: string }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Input type="date" value={value} onChange={(e) => onChange(e.target.value)} />
      <Flex gap="1.5" wrap="wrap">
        {shortcuts.map(([text, get]) => (
          <Button key={text} size="2xs" variant={value === get() ? 'solid' : 'outline'} onClick={() => onChange(get())}>
            {text}
          </Button>
        ))}
        {value && (
          <Button size="2xs" variant="ghost" color="fg.muted" onClick={() => onChange('')}>
            Clear
          </Button>
        )}
      </Flex>
      {value ? <Field.HelperText fontSize="xs">{longDate(value)}</Field.HelperText> : hint && <Field.HelperText fontSize="xs">{hint}</Field.HelperText>}
    </Field.Root>
  )
}
