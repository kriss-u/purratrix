/**
 * A roadmap's health as an icon only: a green check (healthy) or a yellow warning (needs review). The meaning is in the tooltip and the accessible label.
 */
export function HealthBadge({ needsReview }: { needsReview: boolean }) {
  const label = needsReview ? 'Needs review' : 'Healthy'
  return (
    <span role="img" aria-label={label} title={label} style={{ display: 'inline-flex' }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {needsReview ? (
          <>
            <path d="M12 3.5 2.5 20h19L12 3.5Z" fill="#facc15" stroke="#a16207" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M12 10v5" stroke="#713f12" strokeWidth="2" strokeLinecap="round" />
            <circle cx="12" cy="17.6" r="1.1" fill="#713f12" />
          </>
        ) : (
          <>
            <circle cx="12" cy="12" r="9.5" fill="#22c55e" />
            <path d="m7.6 12.3 3 3 5.8-6.2" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
      </svg>
    </span>
  )
}
