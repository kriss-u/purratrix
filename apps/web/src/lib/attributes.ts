import type { AttributeSource, Attributes } from '@purratrix/graph-core'
import { graphql } from '@/gql'

/** The attribute fields every page that asks questions or labels conditions needs. Spread it as `attributes { ...AttributeFields }`. */
export const AttributeFieldsFragment = graphql(`
  fragment AttributeFields on Attribute {
    key
    name
    question
    noun
    kind
    min
    max
    placeholder
    source
    options {
      key
      label
      statement
    }
  }
`)

type AttributeFields = {
  key: string
  name: string
  question: string
  noun: string
  kind: string
  min?: number | null
  max?: number | null
  placeholder?: string | null
  source: string
  options: { key: string; label: string; statement?: string | null }[]
}

/** Turns the API's attribute list into the by-key shape graph-core works with, keeping the editors' order. */
export function toAttributes(list: readonly AttributeFields[] | null | undefined): Attributes {
  return Object.fromEntries(
    (list ?? []).map((a) => [
      a.key,
      {
        source: a.source as AttributeSource,
        kind: a.kind === 'number' ? 'number' : 'choice',
        ...(a.min != null && { min: a.min }),
        ...(a.max != null && { max: a.max }),
        ...(a.placeholder && { placeholder: a.placeholder }),
        name: a.name,
        question: a.question,
        noun: a.noun,
        values: Object.fromEntries(a.options.map((o) => [o.key, o.label])),
        statements: Object.fromEntries(a.options.filter((o) => o.statement).map((o) => [o.key, o.statement!])),
      },
    ]),
  )
}
