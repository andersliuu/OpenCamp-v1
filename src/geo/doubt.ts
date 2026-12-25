import type { PointReport, Restriction } from '../types.ts';

/** A rule that only says nobody knows the rule: see SPECIAL_RULES in pipeline/process.ts, and the notes in rules/overrides.json. */
export const notConfirmed = ({ note }: Pick<Restriction, 'note'>): boolean => /not confirmed/i.test(note ?? '');

/**
 * Why land that no rule closes is still not called open: its camping rules are not confirmed, or it has closures that cannot be drawn.
 * Null for land that is open as far as anyone can tell, and for land with a stricter answer, which stands whatever else is in doubt.
 */
export function doubtAt({ status, restrictions, forest }: Pick<PointReport, 'status' | 'restrictions'> & { forest: { unmapped?: boolean } | null }): 'rules' | 'closures' | null {
  if (status !== 'open') return null;
  return restrictions.some(notConfirmed) ? 'rules' : forest?.unmapped ? 'closures' : null;
}
