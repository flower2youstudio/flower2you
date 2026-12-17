import { createClient } from 'npm:@supabase/supabase-js@2';

const DEFAULT_APP_PUBLIC_URL = 'https://flower2youlukyee.vercel.app';
const STAFF_WITH_ROLE_SELECT =
  'id,username,full_name,nickname,role_id,is_active,is_banned_permanent,banned_until,roles(id,name,allowed_pages,can_manage_users,can_manage_tasks,can_manage_tutorials)';

let cachedClient: any = null;
let cachedUrl = '';
let cachedKey = '';

function getEnv(name: string): string {
  return (
    (globalThis as any)?.Deno?.env?.get?.(name) ??
    (globalThis as any)?.process?.env?.[name] ??
    ''
  );
}

export function getSupabaseAdmin() {
  const url = String(getEnv('SUPABASE_URL') || '').trim();
  const serviceRoleKey = String(getEnv('SUPABASE_SERVICE_ROLE_KEY') || '').trim();

  if (!url || !serviceRoleKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable');
  }

  if (cachedClient && cachedUrl === url && cachedKey === serviceRoleKey) {
    return cachedClient;
  }

  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedUrl = url;
  cachedKey = serviceRoleKey;

  return cachedClient;
}

export function getAppPublicUrl(): string {
  const raw = String(getEnv('APP_PUBLIC_URL') || DEFAULT_APP_PUBLIC_URL).trim();
  const base = raw || DEFAULT_APP_PUBLIC_URL;
  return base.replace(/\/+$/, '');
}

export function getCronSecret(): string {
  return String(getEnv('CRON_SECRET') || '').trim();
}

export async function verifyBearerRequest(req: Request | any, adminClient: any = null) {
  const rawAuthHeader =
    typeof req?.headers?.get === 'function'
      ? req.headers.get('authorization')
      : (req?.headers?.authorization ?? req?.headers?.Authorization ?? '');
  const authHeader = Array.isArray(rawAuthHeader) ? rawAuthHeader[0] : rawAuthHeader;

  if (typeof authHeader !== 'string') {
    return { ok: false, status: 401, error: 'Missing Authorization header' };
  }

  const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token) {
    return { ok: false, status: 401, error: 'Missing or malformed Bearer token' };
  }

  const client = adminClient || getSupabaseAdmin();

  const { data: authData, error: authError } = await client.auth.getUser(token);
  const user = authData?.user || null;

  if (authError || !user) {
    return { ok: false, status: 401, error: 'Invalid or expired authentication token' };
  }

  const staffQuery = client
    .from('staff_users')
    .select(STAFF_WITH_ROLE_SELECT)
    .eq('auth_user_id', user.id);

  const { data: staff, error: staffError } =
    typeof staffQuery.maybeSingle === 'function'
      ? await staffQuery.maybeSingle()
      : await staffQuery.single();

  if (staffError || !staff) {
    return { ok: false, status: 403, error: 'Staff profile not found' };
  }

  if (staff.is_active === false) {
    return { ok: false, status: 403, error: 'Staff account is inactive' };
  }

  if (staff.is_banned_permanent) {
    return { ok: false, status: 403, error: 'Staff account is permanently banned' };
  }

  if (staff.banned_until) {
    const bannedUntilDate = new Date(staff.banned_until);
    if (!Number.isNaN(bannedUntilDate.getTime()) && bannedUntilDate > new Date()) {
      return { ok: false, status: 403, error: 'Staff account is temporarily banned' };
    }
  }

  const role = Array.isArray(staff.roles) ? (staff.roles[0] || null) : (staff.roles || null);
  const roleName = String(role?.name || '').trim().toLowerCase();

  const isAdmin =
    roleName === 'admin' ||
    roleName === 'owner' ||
    Boolean(role?.can_manage_users);
  const canManageTasks = isAdmin || Boolean(role?.can_manage_tasks);
  const canManageTutorials = isAdmin || Boolean(role?.can_manage_tutorials);

  return {
    ok: true,
    user,
    staff,
    role,
    isAdmin,
    canManageTasks,
    canManageTutorials,
  };
}
