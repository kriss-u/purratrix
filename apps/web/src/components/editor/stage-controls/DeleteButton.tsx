'use client'

import { Button, Stack } from '@chakra-ui/react'

/** The red Delete button at the bottom of an inspector panel. */
export function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Stack gap="0">
      <Button size="sm" variant="ghost" colorPalette="red" alignSelf="flex-start" onClick={onClick}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {label}
      </Button>
    </Stack>
  )
}
