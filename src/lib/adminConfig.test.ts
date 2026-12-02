import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn() } }));

import { supabase } from '@/lib/supabase';
import { isUserAdmin } from './adminService';

describe('admin authorization', () => {
  it('does not grant admin access from an email or fallback session', async () => {
    const single = vi.fn().mockResolvedValue({ data: { is_admin: false, role: 'viewer' }, error: null });
    const eq = vi.fn().mockReturnValue({ single });
    const select = vi.fn().mockReturnValue({ eq });
    vi.mocked(supabase.from).mockReturnValue({ select } as any);

    expect(await isUserAdmin('admin-fallback-session', 'vincejvm02@gmail.com')).toBe(false);
    expect(supabase.from).toHaveBeenCalledWith('users');
    expect(eq).toHaveBeenCalledWith('id', 'admin-fallback-session');
  });
});
