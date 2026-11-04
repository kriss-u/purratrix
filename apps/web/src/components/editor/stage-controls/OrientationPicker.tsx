'use client'

import { Box, Field, Flex } from '@chakra-ui/react'
import { short, ACCENT, type Orientation } from './shared'

/**
 * Two cards, one per way a stage divider can run, each showing the bar. The current one is outlined.
 */
export function OrientationPicker({ value, label, onChange }: { value: Orientation; label: string; onChange: (v: Orientation) => void }) {
  return (
    <Field.Root>
      <Field.Label fontSize="sm" fontWeight="medium">Orientation</Field.Label>
      <Flex direction="column" gap="3" w="full" role="radiogroup" aria-label="Orientation">
        {(['vertical', 'horizontal'] as const).map((o) => {
          const on = o === value
          return (
            <Box
              as="button"
              key={o}
              role="radio"
              aria-checked={on}
              aria-label={o === 'vertical' ? 'Vertical' : 'Horizontal'}
              display="block"
              w="full"
              h="150px"
              borderRadius="md"
              overflow="hidden"
              cursor="pointer"
              bg={on ? '#dbeafe' : '#fff'}
              _hover={{ bg: on ? '#dbeafe' : '#f4f4f5' }}
              borderColor={on ? ACCENT : '#d4d4d8'}
              borderWidth="3px"
              boxShadow={on ? `0 0 0 3px ${ACCENT}33` : 'none'}
              onClick={() => onChange(o)}
            >
              <svg width="100%" height="100%" viewBox="0 0 300 150" preserveAspectRatio="xMidYMid meet" aria-hidden style={{ display: 'block' }}>
                {o === 'vertical' ? (
                  <>
                    <rect x="146" y="10" width="8" height="90" fill="#000" />
                    <text x="150" y="134" textAnchor="middle" fontSize="28" fontWeight="500" fill="#000">{short(label, 14)}</text>
                  </>
                ) : (
                  <>
                    <rect x="120" y="71" width="172" height="8" fill="#000" />
                    <text x="108" y="84" textAnchor="end" fontSize="28" fontWeight="500" fill="#000">{short(label, 7)}</text>
                  </>
                )}
              </svg>
            </Box>
          )
        })}
      </Flex>
    </Field.Root>
  )
}
