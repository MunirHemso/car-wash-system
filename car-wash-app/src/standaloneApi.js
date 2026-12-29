import { getSupabaseClient } from './supabaseClient.js';

export const client = () => getSupabaseClient();

function unwrap(result) {
  if (result.error) throw result.error;
  return result.data;
}

export async function getProfile(id) {
  return unwrap(await client().from('profiles')
    .select('id,display_name,role,active').eq('id', id).maybeSingle());
}

export async function allRows(table, sort = 'created_at') {
  const rows = [];
  for (let offset = 0; ; offset += 500) {
    const batch = unwrap(await client().from(table).select('*')
      .order(sort, { ascending: false }).order('id', { ascending: true }).range(offset, offset + 499));
    rows.push(...batch);
    if (batch.length < 500) return rows;
  }
}

export async function loadShop() {
  const settings = unwrap(await client().from('business_settings').select('*').eq('id', true).maybeSingle());
  const tables = ['transactions', 'expenses', 'debts', 'debt_repayments', 'services', 'customers', 'announcements'];
  const entries = await Promise.all(tables.map(async table => [table, await allRows(table)]));
  return { settings, ...Object.fromEntries(entries) };
}

export async function insert(table, values) {
  unwrap(await client().from(table).insert(values));
}

export async function updateRow(table, id, values) {
  const data = unwrap(await client().from(table).update(values).eq('id', id).select('id').single());
  return data;
}

export async function saveSettings(values) {
  unwrap(await client().from('business_settings').upsert({ id: true, ...values }));
}

export async function recordWash(values) {
  return unwrap(await client().rpc('record_wash', values));
}

export async function repayDebt(values) {
  return unwrap(await client().rpc('repay_debt', values));
}
