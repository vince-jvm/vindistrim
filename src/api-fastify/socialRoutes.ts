import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import multipart from '@fastify/multipart';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.warn('Supabase URL or Service Role Key not found in env; routes may fail without proper keys.');
}

const supabase = createClient(SUPABASE_URL || '', SUPABASE_SERVICE_ROLE_KEY || '');

async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const auth = (request.headers as any).authorization as string | undefined;
  const token = auth?.replace('Bearer ', '');
  if (!token) {
    reply.code(401).send({ error: 'Unauthorized' });
    return null;
  }
  try {
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData?.user) {
      reply.code(401).send({ error: 'Invalid token' });
      return null;
    }

    // Attach profile information for RBAC checks
    const uid = userData.user.id;
    const { data: profile, error: profileError } = await supabase.from('profiles').select('id,role,school_id').eq('id', uid).single();
    if (profileError) {
      request.log.warn('Profile lookup failed', profileError);
    }

    return { user: userData.user, profile };
  } catch (err) {
    request.log.error('Auth error', err);
    reply.code(401).send({ error: 'Unauthorized' });
    return null;
  }
}

function isUUID(v: any) {
  return typeof v === 'string' && /^[0-9a-fA-F-]{36,36}$/.test(v);
}

function isPositiveNumber(v: any) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0;
}

export async function registerSocialRoutes(fastify: FastifyInstance) {
  // register multipart for uploads
  await fastify.register(multipart, { limits: { fileSize: 50 * 1024 * 1024 } });

  // GET posts for a school
  fastify.get('/api/social/posts', async (request, reply) => {
    const schoolId = (request.query as any).school_id;
    if (!schoolId) return reply.code(400).send({ error: 'school_id required' });

    try {
      const { data, error } = await supabase
        .from('social_posts')
        .select('id, content, author_id, media_url, created_at')
        .eq('school_id', schoolId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;
      return reply.send({ data });
    } catch (err) {
      request.log.error('Failed to fetch posts', err);
      return reply.code(500).send({ error: 'Failed to fetch posts' });
    }
  });

  // POST create a post (supports multipart file)
  fastify.post('/api/social/posts', async (request: any, reply) => {
    const auth = await authenticate(request, reply);
    if (!auth) return; // authenticate already sent response

    const user = auth.user;
    const profile = auth.profile || { id: null, role: null, school_id: null };

    // parse multipart or json
    const isMultipart = request.isMultipart && request.isMultipart();
    let school_id: string | undefined;
    let content: string | undefined;
    let file: any = null;

    try {
      if (isMultipart) {
        const parts = request.parts();
        for await (const part of parts) {
          if (part.fieldname) {
            if (part.fieldname === 'school_id') {
              school_id = part.value;
            } else if (part.fieldname === 'content') {
              content = part.value;
            }
          }
          if (part.file) {
            file = part;
            break; // only first file supported
          }
        }
      } else {
        const body = request.body || {};
        school_id = body.school_id;
        content = body.content;
      }

      if (!school_id || !isUUID(school_id)) return reply.code(400).send({ error: 'school_id required and must be a UUID' });

      // RBAC: only members of the school or school_admins can post for that school
      if (String(profile.school_id) !== String(school_id) && profile.role !== 'school_admin') {
        return reply.code(403).send({ error: 'You are not a member of this school' });
      }

      let media_url: string | null = null;
      if (file) {
        const buf = await file.toBuffer();
        const ext = (file.filename || 'upload').split('.').pop();
        const path = `vindi-social/${school_id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
        const { error: uploadError } = await supabase.storage.from('vindi-social').upload(path, buf, {
          contentType: file.mimetype || 'application/octet-stream',
          upsert: false,
        });
        if (uploadError) throw uploadError;
        const { data } = supabase.storage.from('vindi-social').getPublicUrl(path);
        media_url = data?.publicUrl || null;
      }

      const { data, error } = await supabase.from('social_posts').insert([
        { school_id, author_id: user.id, content: content || null, media_url },
      ]).select();
      if (error) throw error;
      return reply.code(201).send({ data: data?.[0] || null });
    } catch (err) {
      request.log.error('Create post failed', err);
      return reply.code(500).send({ error: 'Failed to create post' });
    }
  });

  // DELETE post
  fastify.delete('/api/social/posts/:id', async (request, reply) => {
    const auth = await authenticate(request, reply);
    if (!auth) return;
    const user = auth.user;
    const profile = auth.profile || { id: null, role: null };
    const id = (request.params as any).id;
    if (!id) return reply.code(400).send({ error: 'post id required' });
    try {
      const { data: post } = await supabase.from('social_posts').select('id, author_id, school_id').eq('id', id).single();
      if (!post) return reply.code(404).send({ error: 'Post not found' });

      const isAuthor = post.author_id === user.id;
      const isSchoolAdmin = profile.role === 'school_admin';
      if (!isAuthor && !isSchoolAdmin) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
      const { error } = await supabase.from('social_posts').delete().eq('id', id);
      if (error) throw error;
      return reply.send({ success: true });
    } catch (err) {
      request.log.error('Delete post failed', err);
      return reply.code(500).send({ error: 'Failed to delete post' });
    }
  });

  // Payouts endpoints
  fastify.get('/api/social/payouts', async (request, reply) => {
    const user = await authenticate(request, reply);
    if (!user) return;
    const schoolId = (request.query as any).school_id;
    if (!schoolId) return reply.code(400).send({ error: 'school_id required' });
    try {
      const { data, error } = await supabase.from('store_payouts').select('*').eq('school_id', schoolId).order('created_at', { ascending: false }).limit(200);
      if (error) throw error;
      return reply.send({ data });
    } catch (err) {
      request.log.error('Fetch payouts failed', err);
      return reply.code(500).send({ error: 'Failed to fetch payouts' });
    }
  });

  fastify.post('/api/social/payouts', async (request, reply) => {
    const auth = await authenticate(request, reply);
    if (!auth) return;
    const profile = auth.profile || { id: null, role: null, school_id: null };
    try {
      const body = request.body as any;
      const { school_id, store_account_id, amount, currency, reference } = body || {};
      if (!school_id || !store_account_id || amount == null) return reply.code(400).send({ error: 'missing required fields' });
      if (!isUUID(school_id) || !isUUID(store_account_id)) return reply.code(400).send({ error: 'ids must be UUIDs' });
      if (!isPositiveNumber(amount)) return reply.code(400).send({ error: 'amount must be a positive number' });

      // RBAC: only school_admins or owner of store_account can create payouts
      const { data: storeAccount } = await supabase.from('store_accounts').select('id, owner_profile_id, school_id').eq('id', store_account_id).single();
      if (!storeAccount) return reply.code(404).send({ error: 'store account not found' });

      const isOwner = String(storeAccount.owner_profile_id) === String(profile.id);
      const isSchoolAdmin = profile.role === 'school_admin';
      if (!isOwner && !isSchoolAdmin) {
        return reply.code(403).send({ error: 'Forbidden' });
      }

      // Optional: ensure payout school matches store account school
      if (String(storeAccount.school_id) !== String(school_id)) {
        return reply.code(400).send({ error: 'store account does not belong to provided school' });
      }

      const { data, error } = await supabase.from('store_payouts').insert([{ school_id, store_account_id, amount, currency: currency || 'USD', reference, status: 'pending' }]).select();
      if (error) throw error;
      return reply.code(201).send({ data: data?.[0] || null });
    } catch (err) {
      request.log.error('Create payout failed', err);
      return reply.code(500).send({ error: 'Failed to create payout' });
    }
  });
}

export default registerSocialRoutes;
