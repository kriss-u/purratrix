import { Field, Input } from '@chakra-ui/react'

/** A labelled text input with optional helper text under it. */
export function TextField({ label, value, onChange, placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">{label}</Field.Label>
      <Input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      {hint && <Field.HelperText fontSize="xs">{hint}</Field.HelperText>}
    </Field.Root>
  )
}
