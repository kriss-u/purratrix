import { z } from 'zod'

/**
 * The words readers see that each organisation names differently, with what each is for and its default. A university might say "Browse programs",
 * "College" and "Degree"; a company "Browse onboarding", "Team" and "Role". Admins change them under Labels.
 */
export const LABELS: Record<LabelKey, LabelSpec> = {
  browse: { name: 'Home page heading', help: 'Above the cards on the home page.', fallback: 'Browse roadmaps' },
  filterTop: { name: 'First filter', help: 'Filters the home page cards by the top level of the category tree.', fallback: 'Category' },
  filterRows: { name: 'Second filter', help: 'Filters the home page cards by the categories listed on them.', fallback: 'Type' },
}

/** One label admins can change: where it shows and what it says by default. */
export type LabelSpec = {
  /** Its name on the admin's Labels page. */
  name: string
  /** Where it shows, for the admin. */
  help: string
  /** What it says until an admin changes it. */
  fallback: string
}

/** A label's key: `browse` (the home page heading), `filterTop` or `filterRows` (the home page filters). */
export type LabelKey = 'browse' | 'filterTop' | 'filterRows'
/** Every label's text, by key. */
export type Labels = Record<LabelKey, string>
/** Every label's key, in the order the admin page lists them. */
export const LABEL_KEYS = Object.keys(LABELS) as LabelKey[]
/** The longest a label may be, in characters. */
export const MAX_LABEL_LENGTH = 40

/** Every label, the stored value where there is one and the default otherwise. Unknown keys and values that are not text are ignored. */
export function labelsWith(stored: Readonly<Record<string, unknown>> | null | undefined): Labels {
  return Object.fromEntries(LABEL_KEYS.map((k) => [k, typeof stored?.[k] === 'string' && stored[k] ? (stored[k] as string) : LABELS[k].fallback])) as Labels
}

/** What an admin may send: known keys only, each a short line of text. An empty value puts the default back. */
export const LabelsInput = z.partialRecord(z.enum(LABEL_KEYS as [LabelKey, ...LabelKey[]]), z.string().trim().max(MAX_LABEL_LENGTH)).refine(
  (v) => Object.values(v).every((s) => typeof s !== 'string' || !/[\u0000-\u001f\u007f]/.test(s)),
  { message: 'Labels are one line of plain text' },
)
