import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import supertest from 'supertest';

// Mock supabase client before importing the server
vi.mock('@supabase/supabase-js', () => {
  // In-memory DB
  const db: any = {
    social_posts: [],
    profiles: [
      { id: 'user-1', role: 'teacher', school_id: 'school-1' },
      { id: 'admin-1', role: 'school_admin', school_id: 'school-1' },
      { id: 'owner-1', role: 'teacher', school_id: 'school-1' },
      { id: 'other-1', role: 'parent', school_id: 'school-2' },
    ],
    store_accounts: [
      { id: 'store-1', owner_profile_id: 'owner-1', school_id: 'school-1' }
    ],
    store_payouts: [],
  };

  function chain(table: string) {
    const t = (db as any)[table];
    return {
      _filter: null as any,
      select: function () { return this; },
      eq: function (field: string, val: any) { this._filter = (row: any) => row[field] === val; return this; },
      order: function () { return this; },
      limit: async function (n: number) { const rows = (t || []).filter(this._filter || (() => true)).slice(0, n); return { data: rows, error: null }; },
      single: async function () { const rows = (t || []).filter(this._filter || (() => true)); return { data: rows[0] || null, error: null }; },
      insert: async function (arr: any[]) { const items = arr.map((it) => ({ ...it, id: `id-${Math.random().toString(36).slice(2,9)}` })); (t || []).push(...items); return { data: items, error: null }; },
      delete: async function () { const idx = (t || []).findIndex(this._filter); if (idx >= 0) { const [d] = (t || []).splice(idx, 1); return { data: d, error: null }; } return { data: null, error: null }; }
    };
  }

  return {
    createClient: () => ({
      auth: {
        getUser: async (token: string) => {
          const map: any = {
            'token-user1': { user: { id: 'user-1' } },
            'token-admin': { user: { id: 'admin-1' } },
            'token-owner': { user: { id: 'owner-1' } },
            'token-other': { user: { id: 'other-1' } },
          };
          return { data: map[token] || { user: null }, error: null };
        }
      },
      from: (table: string) => chain(table)
    })
  };
});

import build from '../server-fastify';

let app: any;
let request: any;

beforeAll(async () => {
  app = await build();
  await app.ready();
  request = supertest(app.server);
});

afterAll(async () => {
  await app.close();
});

describe('Social Fastify Routes', () => {
  it('GET posts returns empty list initially', async () => {
    const res = await request.get('/api/social/posts').query({ school_id: 'school-1' }).expect(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('POST create post as member succeeds', async () => {
    const res = await request.post('/api/social/posts')
      .set('Authorization', 'Bearer token-user1')
      .send({ school_id: 'school-1', content: 'Hello School' })
      .expect(201);
    expect(res.body.data).toHaveProperty('id');
    expect(res.body.data.content).toBe('Hello School');
  });

  it('DELETE post forbidden for non-author non-admin', async () => {
    // create a post by user-1
    const create = await request.post('/api/social/posts')
      .set('Authorization', 'Bearer token-user1')
      .send({ school_id: 'school-1', content: 'ToDelete' })
      .expect(201);
    const id = create.body.data.id;

    // attempt delete as other user
    await request.delete(`/api/social/posts/${id}`).set('Authorization', 'Bearer token-other').expect(403);
  });

  it('DELETE post allowed for author', async () => {
    const create = await request.post('/api/social/posts')
      .set('Authorization', 'Bearer token-user1')
      .send({ school_id: 'school-1', content: 'ToDelete2' })
      .expect(201);
    const id = create.body.data.id;
    await request.delete(`/api/social/posts/${id}`).set('Authorization', 'Bearer token-user1').expect(200);
  });

  it('POST payout allowed for store owner', async () => {
    const res = await request.post('/api/social/payouts')
      .set('Authorization', 'Bearer token-owner')
      .send({ school_id: 'school-1', store_account_id: 'store-1', amount: 100.5, currency: 'USD' })
      .expect(201);
    expect(res.body.data).toHaveProperty('id');
    expect(res.body.data.amount).toBe(100.5);
  });

  it('POST payout forbidden for non-owner non-admin', async () => {
    await request.post('/api/social/payouts')
      .set('Authorization', 'Bearer token-user1')
      .send({ school_id: 'school-1', store_account_id: 'store-1', amount: 50 })
      .expect(403);
  });
});
