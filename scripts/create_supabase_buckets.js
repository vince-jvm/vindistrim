#!/usr/bin/env node
/**
 * Script to create required Supabase storage buckets for local / initial setup.
 * Requires environment variables: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
 */
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Please set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment.');
  process.exit(1);
}

const supabase = createClient(url, key);

async function ensureBucket(name) {
  try {
    const { data } = await supabase.storage.getBucket(name);
    if (data) {
      console.log(`Bucket already exists: ${name}`);
      return;
    }
  } catch (e) {
    // proceed to create
  }

  try {
    const { error } = await supabase.storage.createBucket(name, { public: true });
    if (error) throw error;
    console.log(`Created bucket: ${name}`);
  } catch (err) {
    console.error(`Failed creating bucket ${name}:`, err.message || err);
  }
}

(async () => {
  await ensureBucket('school-assets');
  await ensureBucket('vindi-social');
  await ensureBucket('files');
  await ensureBucket('assignment-documents');
  console.log('Bucket creation complete (or already present).');
  process.exit(0);
})();
