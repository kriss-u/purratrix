import { Box } from '@chakra-ui/react'

/**
 * The Alt key drawn as a keycap, so it is recognisable without knowing its name: on a Mac it is the ⌥ symbol with "option" printed under it,
 * as on a Mac keyboard; elsewhere it is a cap that says "Alt".
 */
export function Keycap({ mac }: { mac: boolean }) {
  return (
    <Box
      as="span"
      display="inline-flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      minW="7"
      px="1.5"
      py="0.5"
      bg="white"
      color="blue.900"
      borderRadius="sm"
      fontWeight="bold"
      lineHeight="1"
      boxShadow="0 1.5px 0 rgba(0, 0, 0, 0.35)"
      aria-label={mac ? 'Option key' : 'Alt key'}
    >
      {mac ? (
        <>
          <Box as="span" fontSize="12px">⌥</Box>
          <Box as="span" fontSize="7px" fontWeight="semibold" mt="px">option</Box>
        </>
      ) : (
        <Box as="span" fontSize="11px">Alt</Box>
      )}
    </Box>
  )
}
