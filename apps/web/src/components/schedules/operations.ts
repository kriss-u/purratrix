import { graphql } from '@/gql'

export const SaveScheduleMutation = graphql(`
  mutation SaveSchedule($id: PublicID, $name: String!, $description: String) {
    saveSchedule(id: $id, name: $name, description: $description) {
      id
    }
  }
`)

export const CopyScheduleMutation = graphql(`
  mutation CopySchedule($id: PublicID!, $name: String!) {
    copySchedule(id: $id, name: $name) {
      id
    }
  }
`)

export const DeleteScheduleMutation = graphql(`
  mutation DeleteSchedule($id: PublicID!) {
    deleteSchedule(id: $id)
  }
`)

export const SetScheduleRuleMutation = graphql(`
  mutation SetScheduleRule($scheduleId: PublicID!, $type: String!, $period: String!, $rule: JSON) {
    setScheduleRule(scheduleId: $scheduleId, type: $type, period: $period, rule: $rule) {
      id
    }
  }
`)

export const SavePeriodMutation = graphql(`
  mutation SavePeriod($key: String!, $name: String!, $description: String) {
    savePeriod(key: $key, name: $name, description: $description) {
      key
    }
  }
`)

export const ReorderPeriodsMutation = graphql(`
  mutation ReorderPeriods($keys: [String!]!) {
    reorderPeriods(keys: $keys) {
      key
    }
  }
`)

export const SetPeriodArchivedMutation = graphql(`
  mutation SetPeriodArchived($key: String!, $archived: Boolean!) {
    setPeriodArchived(key: $key, archived: $archived) {
      key
    }
  }
`)

export const SaveDeadlineTypeMutation = graphql(`
  mutation SaveDeadlineType($key: String!, $name: String!, $description: String) {
    saveDeadlineType(key: $key, name: $name, description: $description) {
      key
    }
  }
`)

export const ArchiveDeadlineTypeMutation = graphql(`
  mutation ArchiveDeadlineType($key: String!, $archived: Boolean) {
    archiveDeadlineType(key: $key, archived: $archived) {
      key
    }
  }
`)
