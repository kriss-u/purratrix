/**
 * Descriptions of configuration (periods, kinds of deadline, schedules, categories): plain text for editors and the assistant, checked here.
 *
 * @module
 */

import { GraphQLError } from 'graphql'
import { z } from 'zod'

/** The longest a description can be. The database checks the same limit. */
export const DESCRIPTION_MAX = 500

/**
 * What a period, kind of deadline, schedule or category is for, in plain text. Editors read it on the admin pages, and the assistant reads it to
 * understand names that do not explain themselves ("Cohort B", "Q3 window"). Line breaks are kept and tabs become spaces; other control
 * characters are refused.
 */
const Description = z
  .string()
  .transform((s) => s.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').trim())
  .pipe(
    z
      .string()
      .max(DESCRIPTION_MAX)
      .refine((s) => !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(s)),
  )

/**
 * Checks a description from outside. Left out (`undefined`) keeps the saved one, so a caller that only renames never clears it by accident;
 * `null` or blank clears it.
 */
export function cleanDescription(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const parsed = Description.safeParse(value)
  if (!parsed.success) {
    throw new GraphQLError(`Keep the description to plain text of up to ${DESCRIPTION_MAX} characters`, { extensions: { code: 'BAD_USER_INPUT' } })
  }
  return parsed.data || null
}
