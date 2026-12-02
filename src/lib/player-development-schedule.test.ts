import { describe, expect, it } from 'vitest';
import {
  getCalendarMonthDurationDays,
  getPlanEndDate,
  getUpcomingPlayerSessions,
  type PlayerDevelopmentPlan,
} from './player-development-schedule';

const makePlan = (overrides: Partial<PlayerDevelopmentPlan> = {}): PlayerDevelopmentPlan => ({
  id: 'plan-1',
  player_name: 'Alex',
  development_focus: 'Speed & Agility',
  starts_on: '2026-12-07',
  ends_on: '2026-12-13',
  duration_days: 7,
  session_days: [1, 3, 5],
  session_time: '17:00:00',
  session_duration_minutes: 60,
  time_zone: 'UTC',
  notes: null,
  status: 'active',
  created_at: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

describe('player development schedule helpers', () => {
  it('calculates the inclusive end date for a plan duration', () => {
    expect(getPlanEndDate('2026-12-07', 14)).toBe('2026-12-20');
  });

  it('uses the calendar month length for a one-month plan', () => {
    expect(getCalendarMonthDurationDays('2026-12-07')).toBe(31);
    expect(getCalendarMonthDurationDays('2027-01-31')).toBe(28);
  });

  it('generates sessions only on selected weekdays within the plan dates', () => {
    const sessions = getUpcomingPlayerSessions(
      [makePlan()],
      new Date(2026, 11, 6, 12, 0),
    );

    expect(sessions.map(({ date }) => date)).toEqual([
      '2026-12-07',
      '2026-12-09',
      '2026-12-11',
    ]);
  });

  it('omits cancelled plans and sessions already in the past', () => {
    const sessions = getUpcomingPlayerSessions(
      [makePlan(), makePlan({ id: 'cancelled', status: 'cancelled' })],
      new Date('2026-12-09T18:00:00.000Z'),
    );

    expect(sessions.map(({ date }) => date)).toEqual(['2026-12-11']);
  });

  it('converts recurring session times from the plan time zone', () => {
    const sessions = getUpcomingPlayerSessions(
      [makePlan({ time_zone: 'America/New_York' })],
      new Date('2026-12-07T21:30:00.000Z'),
    );

    expect(sessions[0]).toMatchObject({
      date: '2026-12-07',
      time: '17:00',
      timeZone: 'America/New_York',
    });
  });
});
