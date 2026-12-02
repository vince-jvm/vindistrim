export interface PlayerDevelopmentPlan {
  id: string;
  player_name: string;
  development_focus: string;
  starts_on: string;
  ends_on: string;
  duration_days: number;
  session_days: number[];
  session_time: string;
  session_duration_minutes: number;
  time_zone: string;
  notes: string | null;
  status: 'active' | 'cancelled';
  created_at: string;
}

export interface PlayerDevelopmentSession {
  planId: string;
  playerName: string;
  focus: string;
  date: string;
  time: string;
  durationMinutes: number;
  timeZone: string;
}

const parseLocalDate = (date: string): Date => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getZonedDateTimeParts = (date: Date, timeZone: string): Record<string, number> => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  );
};

const getDateStringInTimeZone = (date: Date, timeZone: string): string => {
  const parts = getZonedDateTimeParts(date, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
};

const getZonedTimestamp = (date: string, time: string, timeZone: string): number => {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const targetWallTime = Date.UTC(year, month - 1, day, hours, minutes);
  let timestamp = targetWallTime;

  for (let attempt = 0; attempt < 3; attempt++) {
    const parts = getZonedDateTimeParts(new Date(timestamp), timeZone);
    const representedWallTime = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
    );
    timestamp += targetWallTime - representedWallTime;
  }

  return timestamp;
};

export const getLocalDateString = (date = new Date()): string => formatLocalDate(date);

export const getPlanEndDate = (startDate: string, durationDays: number): string => {
  const endDate = parseLocalDate(startDate);
  endDate.setDate(endDate.getDate() + durationDays - 1);
  return formatLocalDate(endDate);
};

export const getCalendarMonthDurationDays = (startDate: string): number => {
  const start = parseLocalDate(startDate);
  const targetYear = start.getMonth() === 11 ? start.getFullYear() + 1 : start.getFullYear();
  const targetMonth = (start.getMonth() + 1) % 12;
  const targetMonthLastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const anniversary = new Date(
    targetYear,
    targetMonth,
    Math.min(start.getDate(), targetMonthLastDay),
  );
  return Math.round((Date.UTC(targetYear, targetMonth, anniversary.getDate()) -
    Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000);
};

export const getUpcomingPlayerSessions = (
  plans: PlayerDevelopmentPlan[],
  from = new Date(),
  limit = 8,
): PlayerDevelopmentSession[] => {
  const sessions: Array<PlayerDevelopmentSession & { startsAt: number }> = [];

  for (const plan of plans) {
    if (plan.status !== 'active') continue;

    const startDate = parseLocalDate(plan.starts_on);
    const endDate = parseLocalDate(plan.ends_on);
    const todayInPlanTimeZone = parseLocalDate(getDateStringInTimeZone(from, plan.time_zone));
    const cursor = new Date(Math.max(startDate.getTime(), todayInPlanTimeZone.getTime()));

    for (; cursor <= endDate; cursor.setDate(cursor.getDate() + 1)) {
      if (!plan.session_days.includes(cursor.getDay())) continue;

      const sessionDate = formatLocalDate(cursor);
      const startsAt = getZonedTimestamp(sessionDate, plan.session_time, plan.time_zone);
      if (startsAt <= from.getTime()) continue;

      sessions.push({
        planId: plan.id,
        playerName: plan.player_name,
        focus: plan.development_focus,
        date: sessionDate,
        time: plan.session_time.slice(0, 5),
        durationMinutes: plan.session_duration_minutes,
        timeZone: plan.time_zone,
        startsAt,
      });
    }
  }

  return sessions
    .sort((a, b) => a.startsAt - b.startsAt)
    .slice(0, limit)
    .map(({ planId, playerName, focus, date, time, durationMinutes, timeZone }) => ({
      planId,
      playerName,
      focus,
      date,
      time,
      durationMinutes,
      timeZone,
    }));
};
