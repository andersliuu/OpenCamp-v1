import type { Restriction } from '../types.ts';

/** How far from its point a campground is taken to reach, in metres. Off BLM and National Forest land, where nothing else is known, only half as far. */
export const CAMP_RADIUS = 200;

/** The rule that keeps dispersed camping away from an established campground, its own ground included: see restrictionFor and developedSites in pipeline/process.ts. */
export const isCampRule = ({ kind, note }: Pick<Restriction, 'kind' | 'note'>): boolean => kind === 'recsite' && /^Developed campground/.test(note ?? '');

/**
 * BLM land that is closed or day use only, so that a campground's circle must not reach into it.
 * Orders against camping along a forest road or a lake are about camping outside the campgrounds there, whether they say so or not.
 */
export const blocksCamp = ({ kind, status, note }: Pick<Restriction, 'kind' | 'status' | 'note'>, agency: string): boolean =>
  agency === 'BLM' && status === 'no' && kind !== 'recsite' && !/campground/i.test(note ?? '');
