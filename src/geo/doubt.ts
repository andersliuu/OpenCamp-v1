import type { PointReport, Restriction } from '../types.ts';

/** A rule that only says nobody knows the rule: see SPECIAL_RULES in pipeline/process.ts, and the notes in rules/overrides.json. */
export const notConfirmed = ({ note }: Pick<Restriction, 'note'>): boolean => /not confirmed/i.test(note ?? '');

/** Some of what is closed here is not on the map: somewhere in the ranger district, or in an area around this point. */
export const undrawn = ({ restrictions, forest }: Pick<PointReport, 'restrictions'> & { forest: { unmapped?: boolean } | null }): boolean => !!forest?.unmapped || restrictions.some((r) => r.unmapped);

/**
 * Why land that no rule closes is still not called open: its camping rules are not confirmed, or it has closures that cannot be drawn.
 * Null for land that is open as far as anyone can tell, and for land with a stricter answer, which stands whatever else is in doubt.
 */
export function doubtAt({ status, restrictions, forest }: Pick<PointReport, 'status' | 'restrictions'> & { forest: { unmapped?: boolean } | null }): 'rules' | 'closures' | null {
  if (status !== 'open') return null;
  return restrictions.some(notConfirmed) ? 'rules' : undrawn({ restrictions, forest }) ? 'closures' : null;
}
