/**
 * When each kind of deadline falls in each season. A roadmap's term turns these into dates: a rule's year offset is counted from the term's year,
 * so the Fall 2027 priority deadline (Dec 1, offset -1) is Dec 1, 2026.
 * Rules are set per degree level. Only Bachelor's (freshman) has any to start with, because those are the dates the sample roadmap used. The other levels
 * start empty rather than with guesses, and editors fill them in under Deadlines.
 * These are the starting rules. Editors change them in the admin (Deadlines), and seeding never overwrites an edit. Check them against the real calendar.
 */
export const DEADLINE_TYPES = [
  {
    key: 'priority',
    name: 'Priority deadline',
    rules: {
      bachelors_freshman: { fall: { month: 12, day: 1, yearOffset: -1 }, spring: { month: 10, day: 1, yearOffset: -1 }, summer: { month: 2, day: 1, yearOffset: 0 } },
    },
  },
  {
    key: 'regular',
    name: 'Regular deadline',
    rules: {
      bachelors_freshman: { fall: { month: 2, day: 1, yearOffset: 0 }, spring: { month: 11, day: 1, yearOffset: -1 }, summer: { month: 4, day: 15, yearOffset: 0 } },
    },
  },
  // LSU's dates after admission. Only fall is known, so the other seasons have no rule and the step shows no date for them. Check them against LSU's pages each year.
  { key: 'fafsa_priority', name: 'FAFSA priority deadline', rules: { bachelors_freshman: { fall: { month: 12, day: 15, yearOffset: -1 } } } },
  { key: 'enrollment_deposit', name: 'Enrollment deposit deadline', rules: { bachelors_freshman: { fall: { month: 5, day: 1, yearOffset: 0 } } } },
  { key: 'housing_priority', name: 'Housing priority deadline', rules: { bachelors_freshman: { fall: { month: 5, day: 1, yearOffset: 0 } } } },
]
