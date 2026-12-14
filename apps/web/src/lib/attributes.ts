import type { AttributeSource, Attributes } from '@purratrix/graph-core'
import { graphql } from '@/gql'

/**
 * The attribute fields every page that asks questions or labels conditions needs. Spread it as `attributes { ...AttributeFields }`.
 *
 * @internal
 */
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

/** An attribute as the API sends it (see `AttributeFieldsFragment`). */
export type AttributeFields = {
  /** Its key, which never changes. */
  key: string
  /** Its name, as editors see it: "Residency". */
  name: string
  /** The question a person is asked, as a sentence. */
  question: string
  /** What the people who match are called in a sentence: "International students". */
  noun: string
  /** `choice` or `number`. */
  kind: string
  /** For a number: the lowest answer allowed. */
  min?: number | null
  /** For a number: the highest answer allowed. */
  max?: number | null
  /** For a number: the hint shown in the empty field. */
  placeholder?: string | null
  /** Who gives the value: `self`, `admin` or `idp`. */
  source: string
  /** For a choice: its options, in order. */
  options: AttributeFieldsOption[]
}

/** An option of a choice attribute, as the API sends it. */
export type AttributeFieldsOption = {
  /** Its key, which never changes. */
  key: string
  /** The word it stands for. */
  label: string
  /** How a person says it about themselves: "I am an international student". */
  statement?: string | null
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
