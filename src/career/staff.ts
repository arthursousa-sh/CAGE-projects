// staff.ts — M13: where the money goes. Four roles, two levels each, and every
// one of them is read by exactly one rule: the corner's acuity, healing and
// recovery, the weight cut, and the gain of a training session.

import { balance } from '../content';
import type { CareerState } from '../state/store';
import type { Coach } from './coach';

export const STAFF_ROLES = ['coach', 'physio', 'nutrition', 'partners'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type Staff = Record<StaffRole, number>;

export const noStaff: Staff = { coach: 0, physio: 0, nutrition: 0, partners: 0 };

/** The price of the next level, or null at the top. */
export function staffCost(staff: Staff, role: StaffRole): number | null {
  return balance.staff.costs[staff[role]] ?? null;
}

export function hireStaff(career: CareerState, role: StaffRole): CareerState {
  const cost = staffCost(career.staff, role);
  if (cost === null || career.purse < cost) return career;
  return {
    ...career,
    purse: career.purse - cost,
    staff: { ...career.staff, [role]: career.staff[role] + 1 },
  };
}

/** The corner the player hears on fight night. */
export function cornerCoach(career: Pick<CareerState, 'coach' | 'staff'>): Coach | null {
  if (career.coach === null) return null;
  const acuity = Math.min(100, career.coach.acuity + career.staff.coach * balance.staff.coachAcuity);
  return { ...career.coach, acuity };
}
