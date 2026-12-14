/**
 * The GraphQL mutations the Schedules admin page and its dialogs share.
 *
 * @module
 */

import { graphql } from '@/gql'

/**
 * Creates or renames a schedule.
 *
 * @internal
 */
export const SaveScheduleMutation = graphql(`
  mutation SaveSchedule($id: PublicID, $name: String!, $description: String) {
    saveSchedule(id: $id, name: $name, description: $description) {
      id
    }
  }
`)

/**
 * Copies a schedule with its rules.
 *
 * @internal
 */
export const CopyScheduleMutation = graphql(`
  mutation CopySchedule($id: PublicID!, $name: String!) {
    copySchedule(id: $id, name: $name) {
      id
    }
  }
`)

/**
 * Deletes a schedule nothing uses.
 *
 * @internal
 */
export const DeleteScheduleMutation = graphql(`
  mutation DeleteSchedule($id: PublicID!) {
    deleteSchedule(id: $id)
  }
`)

/**
 * Sets or clears when one kind of deadline falls in one period.
 *
 * @internal
 */
export const SetScheduleRuleMutation = graphql(`
  mutation SetScheduleRule($scheduleId: PublicID!, $type: String!, $period: String!, $rule: JSON) {
    setScheduleRule(scheduleId: $scheduleId, type: $type, period: $period, rule: $rule) {
      id
    }
  }
`)

/**
 * Creates or renames a period.
 *
 * @internal
 */
export const SavePeriodMutation = graphql(`
  mutation SavePeriod($key: String!, $name: String!, $description: String) {
    savePeriod(key: $key, name: $name, description: $description) {
      key
    }
  }
`)

/**
 * Puts the periods in a new order.
 *
 * @internal
 */
export const ReorderPeriodsMutation = graphql(`
  mutation ReorderPeriods($keys: [String!]!) {
    reorderPeriods(keys: $keys) {
      key
    }
  }
`)

/**
 * Archives or restores a period.
 *
 * @internal
 */
export const SetPeriodArchivedMutation = graphql(`
  mutation SetPeriodArchived($key: String!, $archived: Boolean!) {
    setPeriodArchived(key: $key, archived: $archived) {
      key
    }
  }
`)

/**
 * Creates or renames a kind of deadline.
 *
 * @internal
 */
export const SaveDeadlineTypeMutation = graphql(`
  mutation SaveDeadlineType($key: String!, $name: String!, $description: String) {
    saveDeadlineType(key: $key, name: $name, description: $description) {
      key
    }
  }
`)

/**
 * Archives or restores a kind of deadline.
 *
 * @internal
 */
export const ArchiveDeadlineTypeMutation = graphql(`
  mutation ArchiveDeadlineType($key: String!, $archived: Boolean) {
    archiveDeadlineType(key: $key, archived: $archived) {
      key
    }
  }
`)
