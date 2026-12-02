import type { MarketingActionType, MarketingAgentMode } from '@/types/aiMarketing';

export const getPermittedAgentActions = (mode: MarketingAgentMode): MarketingActionType[] => {
  if (mode === 'copilot') return ['analyze', 'plan'];
  if (mode === 'semi_autonomous') return ['analyze', 'plan', 'create', 'measure', 'execute'];
  return ['analyze', 'plan', 'create', 'measure', 'execute', 'optimize'];
};

export const requiresApproval = (action: MarketingActionType): boolean => action === 'execute' || action === 'optimize';

export const canExecuteApprovedAction = (actionName: string, approvalStatus: string): boolean =>
  approvalStatus === 'approved' && ['create_draft', 'calendar_update'].includes(actionName);
