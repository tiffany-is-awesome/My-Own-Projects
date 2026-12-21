// Optional age and height for each family member. Used to size mannequins (so a child really looks smaller than a
// parent), to describe each person in AI family photos, and to treat young children as children in suggestions.
// Both are optional: without them, adults are drawn at a standard size and children at a typical child size.

const ADULT_CM = 175; // the size the mannequin is drawn at

/** Typical height for a child of this age (cm). A rough guide only, used when no height is entered. */
export function typicalHeight(age) {
  if (age == null || age === '') return null;
  const a = Number(age);
  if (!(a >= 0)) return null;
  if (a < 1) return 70;
  if (a <= 12) return Math.round(77 + 6.5 * a);   // about 90 cm at 2, 122 cm at 7, 155 cm at 12
  if (a < 16) return Math.round(155 + 4 * (a - 12)); // teens
  return null; // adults: use the standard size unless a height is given
}

/** The person's height in cm: what was entered, else typical for their age, else a default for adult/child. */
export function heightOf(p = {}) {
  const h = Number(p.height);
  if (h >= 50 && h <= 230) return h;
  return typicalHeight(p.age) || (p.kind === 'child' ? 125 : ADULT_CM);
}

/** Mannequin size relative to a standard adult (1 = 175 cm). */
export function sizeOf(p = {}) {
  return Math.max(0.42, Math.min(1.1, heightOf(p) / ADULT_CM));
}

/** Under 13 counts as a child (for the mannequin and for suggestions). */
export const kindForAge = (age) => (age !== '' && age != null && Number(age) < 13 ? 'child' : 'adult');

/** Words describing a person for an AI photo, from what was entered (no guessing beyond age group). */
export function describePerson(p = {}) {
  const age = p.age !== '' && p.age != null ? Number(p.age) : null;
  const who = age != null ? (age < 13 ? `a child about ${age} years old` : age < 18 ? `a teenager about ${age} years old` : `an adult about ${age} years old`)
    : p.kind === 'child' ? 'a child' : 'an adult';
  const h = Number(p.height);
  return h >= 50 && h <= 230 ? `${who}, about ${h} cm tall` : who;
}
