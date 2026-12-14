import { Box, Flex, Stack, Text } from '@chakra-ui/react'
import type { CompileIssue } from '@purratrix/graph-core'

/** Lists the problems the publish check would report for the current draft. */
export function IssueList({ issues }: { issues: CompileIssue[] }) {
  if (issues.length === 0) {
    return <Text fontSize="sm" color="fg.muted">No problems found. This draft is ready to publish.</Text>
  }
  return (
    <Stack gap="2">
      {issues.map((i, n) => (
        <Flex key={n} gap="2" fontSize="sm" borderWidth="1px" borderColor="border.error" bg="bg.error" color="fg.error" borderRadius="md" p="3">
          <Box as="span" aria-hidden fontWeight="bold">!</Box>
          <Text>{i.message}{i.nodeId ? ` (${i.nodeId})` : ''}</Text>
        </Flex>
      ))}
    </Stack>
  )
}
