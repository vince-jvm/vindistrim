CREATE OR REPLACE FUNCTION public.get_admin_analytics_dashboard(
  p_start timestamptz,
  p_end timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bucket interval;
  v_bucket_start timestamptz;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND (u.is_admin::text IN ('true', 't', '1') OR u.role = 'admin')
  ) THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start THEN
    RAISE EXCEPTION 'Invalid analytics date range' USING ERRCODE = '22023';
  END IF;

  v_bucket := CASE WHEN p_end - p_start <= interval '1 day' THEN interval '1 hour' ELSE interval '1 day' END;
  v_bucket_start := date_trunc(CASE WHEN v_bucket = interval '1 hour' THEN 'hour' ELSE 'day' END, p_start);

  SELECT jsonb_build_object(
    'stream_summary', jsonb_build_object(
      'active_streams', (SELECT count(*) FROM public.streams s WHERE s.status = 'live'),
      'active_viewers', (SELECT coalesce(sum(s.viewer_count), 0) FROM public.streams s WHERE s.status = 'live'),
      'streams_started', (
        SELECT count(*) FROM public.streams s
        WHERE s.created_at >= p_start AND s.created_at < p_end
      ),
      'views', (
        SELECT count(*) FROM public.view_events e
        WHERE e.resource_type = 'stream'
          AND e.created_at >= p_start AND e.created_at < p_end
      ),
      'unique_viewers', (
        SELECT count(DISTINCT e.viewer_session_id) FROM public.view_events e
        WHERE e.resource_type = 'stream'
          AND e.created_at >= p_start AND e.created_at < p_end
      )
    ),
    'view_trend', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'bucket', b.bucket,
        'label', CASE WHEN v_bucket = interval '1 hour'
          THEN to_char(b.bucket, 'HH24:00')
          ELSE to_char(b.bucket, 'Mon DD')
        END,
        'views', coalesce(v.views, 0),
        'unique_viewers', coalesce(v.unique_viewers, 0)
      ) ORDER BY b.bucket), '[]'::jsonb)
      FROM generate_series(v_bucket_start, date_trunc(
        CASE WHEN v_bucket = interval '1 hour' THEN 'hour' ELSE 'day' END, p_end
      ), v_bucket) AS b(bucket)
      LEFT JOIN LATERAL (
        SELECT count(*) AS views, count(DISTINCT e.viewer_session_id) AS unique_viewers
        FROM public.view_events e
        WHERE e.resource_type = 'stream'
          AND e.created_at >= b.bucket
          AND e.created_at < b.bucket + v_bucket
          AND e.created_at >= p_start
          AND e.created_at < p_end
      ) v ON true
    ),
    'chat_summary', jsonb_build_object(
      'live_chat_sessions', (
        SELECT count(*) FROM public.live_chat_participants p
        WHERE p.joined_at >= p_start AND p.joined_at < p_end
      ),
      'live_chat_participants', (
        SELECT count(DISTINCT p.participant_id) FROM public.live_chat_participants p
        WHERE p.joined_at >= p_start AND p.joined_at < p_end
      ),
      'connected_live_chat_participants', (
        SELECT count(*) FROM public.live_chat_participants p
        WHERE p.left_at IS NULL AND p.last_seen_at >= now() - interval '45 seconds'
      ),
      'live_chat_messages', (
        SELECT count(*) FROM public.live_chat_interactions i
        WHERE i.event_type = 'message' AND i.created_at >= p_start AND i.created_at < p_end
      ),
      'meeting_chat_messages', (
        SELECT count(*) FROM public.service_chat_messages m
        WHERE m.created_at >= p_start AND m.created_at < p_end
          AND coalesce(m.is_deleted, false) = false
      ),
      'average_live_chat_duration_seconds', (
        SELECT coalesce(round(avg(
          CASE
            WHEN p.left_at IS NOT NULL THEN p.duration_seconds
            WHEN p.last_seen_at >= now() - interval '45 seconds'
              THEN greatest(p.duration_seconds, floor(extract(epoch FROM (now() - p.joined_at)))::integer)
            ELSE greatest(p.duration_seconds, floor(extract(epoch FROM (p.last_seen_at - p.joined_at)))::integer)
          END
        )), 0)
        FROM public.live_chat_participants p
        WHERE p.joined_at >= p_start AND p.joined_at < p_end
      )
    ),
    'chat_countries', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'country', country,
        'participants', participants,
        'percentage', round(participants * 100.0 / nullif(total, 0), 1)
      ) ORDER BY participants DESC), '[]'::jsonb)
      FROM (
        SELECT country, count(DISTINCT participant_id) AS participants,
          sum(count(DISTINCT participant_id)) OVER () AS total
        FROM public.live_chat_participants
        WHERE joined_at >= p_start AND joined_at < p_end
          AND nullif(trim(country), '') IS NOT NULL
        GROUP BY country
        ORDER BY participants DESC
        LIMIT 8
      ) countries
    ),
    'meeting_summary', jsonb_build_object(
      'rooms', (
        SELECT count(*) FROM public.interactive_service_rooms r
        WHERE r.created_at >= p_start AND r.created_at < p_end
      ),
      'active_rooms', (
        SELECT count(*) FROM public.interactive_service_rooms r WHERE r.is_permanent = true
      ),
      'connected_participants', (
        SELECT coalesce(sum(r.participant_count), 0)
        FROM public.interactive_service_rooms r WHERE r.is_active = true
      ),
      'chat_messages', (
        SELECT count(*) FROM public.service_chat_messages m
        WHERE m.created_at >= p_start AND m.created_at < p_end
          AND coalesce(m.is_deleted, false) = false
      )
    ),
    'meeting_rooms', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'room_code', r.room_code,
        'title', coalesce(nullif(r.title, ''), 'Untitled room'),
        'is_active', r.is_active,
        'is_permanent', coalesce(r.is_permanent, false),
        'is_recording', r.is_recording,
        'participant_count', coalesce(r.participant_count, 0),
        'max_participants', coalesce(r.max_participants, 0),
        'created_at', r.created_at,
        'chat_messages', coalesce(m.message_count, 0)
      ) ORDER BY r.is_active DESC, r.created_at DESC), '[]'::jsonb)
      FROM public.interactive_service_rooms r
      LEFT JOIN LATERAL (
        SELECT count(*) AS message_count
        FROM public.service_chat_messages scm
        WHERE scm.room_code = r.room_code
          AND scm.created_at >= p_start AND scm.created_at < p_end
          AND coalesce(scm.is_deleted, false) = false
      ) m ON true
      WHERE r.is_permanent = true OR r.created_at >= p_start OR r.is_active = true
    ),
    'ad_performance', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id,
        'sponsor', coalesce(nullif(a.advertiser_name, ''), a.ad_title),
        'impressions', coalesce(a.impressions, 0),
        'clicks', coalesce(a.clicks, 0),
        'ctr', CASE WHEN coalesce(a.impressions, 0) > 0
          THEN round(a.clicks * 100.0 / a.impressions, 2)
          ELSE 0
        END
      ) ORDER BY coalesce(a.impressions, 0) DESC, a.created_at DESC), '[]'::jsonb)
      FROM public.ad_listings a
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_analytics_dashboard(timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_admin_analytics_dashboard(timestamptz, timestamptz) TO authenticated;

NOTIFY pgrst, 'reload schema';
