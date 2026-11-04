import { Button, Flex, Text } from '@chakra-ui/react'

/** A "Length" row with shorter and longer buttons that move by 10 within [min, max]. */
export function LengthStepper({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <Flex align="center" gap="2">
      <Text fontSize="sm" fontWeight="medium">Length</Text>
      <Button size="xs" variant="outline" aria-label="Shorter" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 10))}>-</Button>
      <Text fontSize="sm" minW="10" textAlign="center">{Math.round(value)}</Text>
      <Button size="xs" variant="outline" aria-label="Longer" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 10))}>+</Button>
    </Flex>
  )
}
