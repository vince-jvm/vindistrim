ALTER TABLE public.service_chat_messages
  ADD COLUMN IF NOT EXISTS client_action_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_chat_messages_client_action_id
  ON public.service_chat_messages (client_action_id)
  WHERE client_action_id IS NOT NULL;
