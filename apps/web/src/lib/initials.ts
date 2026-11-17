/** Up to two initials from a name, or the first letter of the email when there is no name. */
export function initials(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? words[0]![0]! + words[words.length - 1]![0]! : (words[0]?.slice(0, 2) ?? email.slice(0, 1))
  return letters.toUpperCase()
}
