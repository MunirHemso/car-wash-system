import { createClient } from '@supabase/supabase-js';

let client;

export function getSupabaseClient() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error('Supabase configuration is missing for this installation.');
  }
  if (!publishableKey.startsWith('sb_publishable_')) {
    throw new Error('Use a Supabase publishable key; never expose a server or secret key.');
  }
  if (!client) client = createClient(url, publishableKey);
  return client;
}

export async function signInWithSupabasePassword(email, password) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const profile = await readCurrentProfile();
  if (!profile) throw new Error('Your account is not active for this shop.');
  return { user: data.user, profile };
}

export async function readCurrentProfile() {
  const supabase = getSupabaseClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) return null;
  const { data, error } = await supabase.from('profiles')
    .select('id,display_name,role,active')
    .eq('id', user.id).maybeSingle();
  if (error) throw error;
  return data?.active ? data : null;
}

export async function readBusinessSettings() {
  const { data, error } = await getSupabaseClient().from('business_settings')
    .select('name,phone,address,tax_number,currency,language,timezone')
    .eq('id', true).maybeSingle();
  if (error) throw error;
  return data;
}

