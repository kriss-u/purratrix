import { Button, type ButtonProps } from '@chakra-ui/react'

/** A compact icon button for the floating toolbar. `active` marks the current tool. Extra props pass through, so it can be a menu trigger. */
export function ToolButton({ label, onClick, disabled, active, children, ...rest }: { label: string; active?: boolean } & Omit<ButtonProps, 'aria-label' | 'title'>) {
  return (
    <Button size="xs" variant="ghost" minW="7" h="7" px="1.5" onClick={onClick} disabled={disabled} title={label} aria-label={label} aria-pressed={active} bg={active ? 'bg.muted' : undefined} {...rest}>
      {children}
    </Button>
  )
}
