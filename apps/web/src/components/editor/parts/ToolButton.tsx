import { Button } from '@chakra-ui/react'

/** A compact icon button for the floating toolbar. `active` marks the current tool. */
export function ToolButton({ label, onClick, disabled, active, children }: { label: string; onClick?: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <Button size="xs" variant="ghost" minW="7" h="7" px="1.5" onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={active} bg={active ? 'bg.muted' : undefined}>
      {children}
    </Button>
  )
}
