import { graphql } from '@/gql'

export const SaveDegreeLevelMutation = graphql(`
  mutation SaveDegreeLevel($key: String!, $name: String!, $abbreviation: String) {
    saveDegreeLevel(key: $key, name: $name, abbreviation: $abbreviation) {
      key
    }
  }
`)

export const ArchiveDegreeLevelMutation = graphql(`
  mutation ArchiveDegreeLevel($key: String!) {
    archiveDegreeLevel(key: $key) {
      key
    }
  }
`)

export const SaveDeadlineTypeMutation = graphql(`
  mutation SaveDeadlineType($key: String!, $name: String!, $level: String!, $rules: JSON!) {
    saveDeadlineType(key: $key, name: $name, level: $level, rules: $rules) {
      key
    }
  }
`)

export const CopyDeadlineRulesMutation = graphql(`
  mutation CopyDeadlineRules($key: String!, $fromLevel: String!, $toLevel: String!) {
    copyDeadlineRules(key: $key, fromLevel: $fromLevel, toLevel: $toLevel) {
      key
    }
  }
`)

export const ArchiveDeadlineTypeMutation = graphql(`
  mutation ArchiveDeadlineType($key: String!) {
    archiveDeadlineType(key: $key) {
      key
    }
  }
`)
