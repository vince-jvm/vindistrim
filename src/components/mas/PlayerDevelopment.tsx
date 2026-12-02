import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3, Dumbbell, Loader2, Plus, X } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import {
  getCalendarMonthDurationDays,
  getLocalDateString,
  getPlanEndDate,
  getUpcomingPlayerSessions,
  type PlayerDevelopmentPlan,
} from '@/lib/player-development-schedule';

const weekDays = [
  { value: 0, label: 'Sun' },
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
];

const developmentFocuses = [
  'Technical Skills',
  'Tactical Awareness',
  'Speed & Agility',
  'Strength & Conditioning',
  'Endurance',
  'Recovery & Mobility',
  'Custom',
];

const formatPlanDate = (date: string): string => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const PlayerDevelopment: React.FC = () => {
  const { user } = useAuth();
  const [plans, setPlans] = useState<PlayerDevelopmentPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancelingPlanId, setCancelingPlanId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('');
  const [focus, setFocus] = useState('Speed & Agility');
  const [customFocus, setCustomFocus] = useState('');
  const [startsOn, setStartsOn] = useState(getLocalDateString());
  const [duration, setDuration] = useState('7');
  const [customDurationDays, setCustomDurationDays] = useState('21');
  const [sessionDays, setSessionDays] = useState([1, 3, 5]);
  const [sessionTime, setSessionTime] = useState('17:00');
  const [sessionDuration, setSessionDuration] = useState('60');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setPlans([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    void supabase
      .from('player_development_plans')
      .select('*')
      .eq('owner_id', user.id)
      .eq('status', 'active')
      .order('starts_on', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error('[PlayerDevelopment] Could not load schedules:', error);
          toast({
            title: 'Could not load schedules',
            description: error.message,
            variant: 'destructive',
          });
          return;
        }
        setPlans((data ?? []) as PlayerDevelopmentPlan[]);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('[PlayerDevelopment] Schedule request failed:', error);
        toast({
          title: 'Could not load schedules',
          description: error instanceof Error ? error.message : 'Please try again.',
          variant: 'destructive',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const upcomingSessions = useMemo(
    () => getUpcomingPlayerSessions(plans, new Date(), 8),
    [plans],
  );

  const toggleSessionDay = (day: number) => {
    setSessionDays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  };

  const handleCreatePlan = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const durationDays = duration === 'custom'
      ? Number(customDurationDays)
      : duration === 'month'
        ? getCalendarMonthDurationDays(startsOn)
        : Number(duration);
    const selectedFocus = focus === 'Custom' ? customFocus.trim() : focus;

    if (!user?.id) {
      toast({ title: 'Sign in required', description: 'Sign in to schedule player development.' });
      return;
    }
    if (!playerName.trim() || !selectedFocus || !startsOn || sessionDays.length === 0) {
      toast({
        title: 'Complete the schedule details',
        description: 'Enter a player, development focus, start date, and at least one session day.',
        variant: 'destructive',
      });
      return;
    }
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365) {
      toast({
        title: 'Invalid plan duration',
        description: 'Choose a duration between 1 and 365 days.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const { data, error } = await supabase
        .from('player_development_plans')
        .insert({
          owner_id: user.id,
          player_name: playerName.trim(),
          development_focus: selectedFocus,
          starts_on: startsOn,
          ends_on: getPlanEndDate(startsOn, durationDays),
          duration_days: durationDays,
          session_days: sessionDays,
          session_time: sessionTime,
          session_duration_minutes: Number(sessionDuration),
          time_zone: timeZone,
          notes: notes.trim() || null,
        })
        .select('*')
        .single();

      if (error) throw error;
      setPlans((current) =>
        [...current, data as PlayerDevelopmentPlan].sort((a, b) => a.starts_on.localeCompare(b.starts_on)),
      );
      setPlayerName('');
      setNotes('');
      toast({ title: 'Development plan scheduled', description: `${selectedFocus} sessions are on the calendar.` });
    } catch (error) {
      console.error('[PlayerDevelopment] Could not save schedule:', error);
      toast({
        title: 'Could not schedule development',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const cancelPlan = async (planId: string) => {
    if (!user?.id) return;
    setCancelingPlanId(planId);
    try {
      const { error } = await supabase
        .from('player_development_plans')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', planId)
        .eq('owner_id', user.id);
      if (error) throw error;
      setPlans((current) => current.filter((plan) => plan.id !== planId));
      toast({ title: 'Plan cancelled' });
    } catch (error) {
      console.error('[PlayerDevelopment] Could not cancel schedule:', error);
      toast({
        title: 'Could not cancel plan',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setCancelingPlanId(null);
    }
  };

  return (
    <main className="min-h-screen bg-gray-950 px-4 pb-12 pt-24 text-white sm:px-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-3">
              <Dumbbell className="h-6 w-6 text-cyan-300" />
            </div>
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">Player Development</h1>
              <p className="text-sm text-gray-400">Build repeatable training plans for your players.</p>
            </div>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(360px,0.9fr)]">
          <Card className="border-gray-800 bg-gray-900/80 text-white">
            <CardHeader>
              <CardTitle>Schedule a development plan</CardTitle>
              <CardDescription className="text-gray-400">
                Choose a plan length and the days and time sessions repeat.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-5" onSubmit={handleCreatePlan}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2 text-sm text-gray-300">
                    Player name
                    <input
                      value={playerName}
                      onChange={(event) => setPlayerName(event.target.value)}
                      required
                      maxLength={100}
                      placeholder="Enter player name"
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white placeholder:text-gray-600"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-gray-300">
                    Development focus
                    <select
                      value={focus}
                      onChange={(event) => setFocus(event.target.value)}
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white"
                    >
                      {developmentFocuses.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </label>
                </div>

                {focus === 'Custom' && (
                  <label className="block space-y-2 text-sm text-gray-300">
                    Custom focus
                    <input
                      value={customFocus}
                      onChange={(event) => setCustomFocus(event.target.value)}
                      required
                      maxLength={100}
                      placeholder="Describe the development focus"
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white placeholder:text-gray-600"
                    />
                  </label>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2 text-sm text-gray-300">
                    Start date
                    <input
                      type="date"
                      value={startsOn}
                      min={getLocalDateString()}
                      onChange={(event) => setStartsOn(event.target.value)}
                      required
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-gray-300">
                    Plan duration
                    <select
                      value={duration}
                      onChange={(event) => setDuration(event.target.value)}
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white"
                    >
                      <option value="7">1 week</option>
                      <option value="14">2 weeks</option>
                      <option value="month">1 month</option>
                      <option value="custom">Custom duration</option>
                    </select>
                  </label>
                </div>

                {duration === 'custom' && (
                  <label className="block space-y-2 text-sm text-gray-300">
                    Custom duration (days)
                    <input
                      type="number"
                      min="1"
                      max="365"
                      value={customDurationDays}
                      onChange={(event) => setCustomDurationDays(event.target.value)}
                      required
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white"
                    />
                  </label>
                )}

                <fieldset className="space-y-2">
                  <legend className="text-sm text-gray-300">Repeat on</legend>
                  <div className="flex flex-wrap gap-2">
                    {weekDays.map((day) => {
                      const selected = sessionDays.includes(day.value);
                      return (
                        <button
                          key={day.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleSessionDay(day.value)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                            selected
                              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                              : 'border-gray-700 bg-gray-950 text-gray-400 hover:border-gray-500'
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-2 text-sm text-gray-300">
                    Session time
                    <input
                      type="time"
                      value={sessionTime}
                      onChange={(event) => setSessionTime(event.target.value)}
                      required
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="space-y-2 text-sm text-gray-300">
                    Session length
                    <select
                      value={sessionDuration}
                      onChange={(event) => setSessionDuration(event.target.value)}
                      className="w-full rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white"
                    >
                      <option value="30">30 minutes</option>
                      <option value="45">45 minutes</option>
                      <option value="60">60 minutes</option>
                      <option value="90">90 minutes</option>
                      <option value="120">2 hours</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-2 text-sm text-gray-300">
                  Notes <span className="text-gray-500">(optional)</span>
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    maxLength={1000}
                    rows={3}
                    placeholder="Add coaching notes or goals"
                    className="w-full resize-y rounded-lg border border-gray-700 bg-gray-950 px-3 py-2 text-white placeholder:text-gray-600"
                  />
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-3 font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  {saving ? 'Scheduling...' : 'Schedule development plan'}
                </button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="border-gray-800 bg-gray-900/80 text-white">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-cyan-300" />
                  Upcoming sessions
                </CardTitle>
                <CardDescription className="text-gray-400">
                  Times use the time zone selected when the plan was created.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-cyan-300" /></div>
                ) : upcomingSessions.length > 0 ? (
                  <div className="space-y-3">
                    {upcomingSessions.map((session, index) => (
                      <div key={`${session.planId}-${session.date}-${index}`} className="rounded-xl border border-gray-800 bg-gray-950/70 p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">{session.playerName}</p>
                            <p className="text-xs text-cyan-200">{session.focus}</p>
                          </div>
                          <span className="whitespace-nowrap text-xs text-gray-400">
                            {formatPlanDate(session.date)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center gap-3 text-xs text-gray-400">
                          <span className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" />{session.time}</span>
                          <span>{session.durationMinutes} min</span>
                          <span className="truncate" title={session.timeZone}>{session.timeZone}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-gray-500">No upcoming sessions. Schedule a plan to get started.</p>
                )}
              </CardContent>
            </Card>

            <Card className="border-gray-800 bg-gray-900/80 text-white">
              <CardHeader>
                <CardTitle>Active plans</CardTitle>
                <CardDescription className="text-gray-400">{plans.length} scheduled plan{plans.length === 1 ? '' : 's'}</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-cyan-300" /></div>
                ) : plans.length > 0 ? (
                  <div className="space-y-3">
                    {plans.map((plan) => (
                      <div key={plan.id} className="rounded-xl border border-gray-800 bg-gray-950/70 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">{plan.player_name}</p>
                            <p className="text-xs text-cyan-200">{plan.development_focus}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void cancelPlan(plan.id)}
                            disabled={cancelingPlanId === plan.id}
                            aria-label={`Cancel ${plan.player_name}'s plan`}
                            className="rounded-md p-1 text-gray-500 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                          >
                            {cancelingPlanId === plan.id
                              ? <Loader2 className="h-4 w-4 animate-spin" />
                              : <X className="h-4 w-4" />}
                          </button>
                        </div>
                        <p className="mt-2 text-xs text-gray-400">
                          {formatPlanDate(plan.starts_on)} – {formatPlanDate(plan.ends_on)} · {plan.duration_days} days
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {plan.session_days.map((day) => weekDays.find((item) => item.value === day)?.label).filter(Boolean).join(', ')} · {plan.session_time.slice(0, 5)}
                        </p>
                        {plan.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-gray-400">{plan.notes}</p>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-gray-500">You haven’t scheduled a player development plan yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  );
};

export default PlayerDevelopment;
