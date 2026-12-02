import { describe, expect, it } from 'vitest';
import { canExecuteApprovedAction, getPermittedAgentActions, requiresApproval } from './policy';

describe('AI Marketing policy', () => {
  it('keeps copilot recommendation-only', () => {
    expect(getPermittedAgentActions('copilot')).toEqual(['analyze', 'plan']);
  });

  it('requires approval for execution and optimization', () => {
    expect(requiresApproval('execute')).toBe(true);
    expect(requiresApproval('optimize')).toBe(true);
    expect(requiresApproval('create')).toBe(false);
  });

  it('allows only approved internal actions to execute', () => {
    expect(canExecuteApprovedAction('calendar_update', 'approved')).toBe(true);
    expect(canExecuteApprovedAction('calendar_update', 'pending')).toBe(false);
    expect(canExecuteApprovedAction('publish_social', 'approved')).toBe(false);
  });
});