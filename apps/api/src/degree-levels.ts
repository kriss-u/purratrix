/**
 * The degree levels a roadmap can be for. Deadlines differ between them, so each roadmap has one and its term dates come from that level's rules.
 * Editors manage the list in the admin (Deadlines). Seeding only adds the ones that are missing, so it never overwrites an edit.
 */
export const DEGREE_LEVELS = [
  { key: 'bachelors_freshman', name: "Bachelor's (freshman)", abbreviation: 'BS' },
  { key: 'bachelors_transfer', name: "Bachelor's (transfer)", abbreviation: 'BS' },
  { key: 'bachelors_reentry', name: "Bachelor's (re-entry)", abbreviation: 'BS' },
  { key: 'masters', name: "Master's", abbreviation: 'MS' },
  { key: 'phd', name: 'PhD', abbreviation: 'PhD' },
]
