import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_ANON_KEY in your environment before running this script.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function run() {
  try {
    const email = `e2e+${Date.now()}@example.com`;
    const password = 'Test1234!';
    console.log('Signing up test user:', email);
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password, options: { data: { full_name: 'E2E Tester', role: 'admin' } } });
    if (signUpError) {
      console.error('SignUp error:', signUpError.message || signUpError);
      return;
    }
    // Sign in to get session
    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) {
      console.error('SignIn error:', signInError.message || signInError);
      return;
    }
    const user = signInData.user;
    console.log('Signed in as user id:', user.id);

    // Create school with admin_id = user.id
    const schoolPayload = { name: `E2E School ${Date.now()}`, email: email, admin_id: user.id };
    console.log('Creating school:', schoolPayload.name);
    const { data: schoolData, error: schoolError } = await supabase.from('schools').insert([schoolPayload]).select().single();
    if (schoolError) {
      console.error('Create school error:', schoolError.message || schoolError);
      return;
    }
    console.log('School created:', schoolData.id);

    // Try to post announcement to announcements_extended, fallback to announcements
    const announcementPayload = { school_id: schoolData.id, title: 'E2E Test Announcement', body: 'This is a test announcement created by the e2e script.', posted_by: user.id };
    console.log('Posting announcement...');
    let res = await supabase.from('announcements_extended').insert([announcementPayload]).select().single();
    if (res.error) {
      console.warn('announcements_extended insert failed, trying announcements table:', res.error.message || res.error);
      res = await supabase.from('announcements').insert([announcementPayload]).select().single();
      if (res.error) {
        console.error('Failed to insert announcement:', res.error.message || res.error);
      } else {
        console.log('Inserted into announcements:', res.data.id);
      }
    } else {
      console.log('Inserted into announcements_extended:', res.data.id);
    }

    // Try to post a social post
    const postPayload = { school_id: schoolData.id, author_id: user.id, content: 'E2E social post test', post_type: 'post' };
    console.log('Creating social post...');
    const { data: postData, error: postError } = await supabase.from('social_posts').insert([postPayload]).select().single();
    if (postError) {
      console.error('Social post insert failed (table may not exist or RLS):', postError.message || postError);
    } else {
      console.log('Social post created:', postData.id);
    }

    console.log('E2E script finished. Clean up manually if needed.');
  } catch (err) {
    console.error('Unexpected error running E2E script:', err);
  }
}

run();
