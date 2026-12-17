import crypto from 'node:crypto';
import { safeEqual } from './auth.js';

const MAX_PENDING_REQUESTS = 100;
const MAX_STORED_REQUESTS = 200;
const DEVICES = new Set(['android', 'ios', 'windows', 'linux', 'macos']);

export const buildConnectCommands = ({ publicUrl, key }) => ({
  linux: `sudo tailscale up --login-server ${publicUrl} --authkey ${key}`,
  windows: `tailscale up --login-server ${publicUrl} --authkey ${key}`,
  macos: `tailscale up --login-server ${publicUrl} --authkey ${key}`,
  android: `Tailscale (Android) › Custom Server: ${publicUrl} · Key: ${key}`,
  ios: `Tailscale (iOS) › Custom Server: ${publicUrl} · Key: ${key}`,
});

export const createHeadscaleManager = ({
  apiUrl = '',
  apiKey = '',
  publicUrl = '',
  defaultUser = 'watchparty',
  fetchImpl = fetch,
  now = Date.now,
} = {}) => {
  const base = apiUrl.replace(/\/+$/, '');
  const pub = (publicUrl || base).replace(/\/+$/, '');
  const requests = new Map();

  const isConfigured = () => Boolean(base && apiKey);

  const pruneRequests = () => {
    if (requests.size <= MAX_STORED_REQUESTS) return;
    for (const [id, entry] of requests) {
      if (entry.status !== 'pending') {
        requests.delete(id);
        if (requests.size <= MAX_STORED_REQUESTS) break;
      }
    }
  };

  const hsFetch = async (path, options = {}) => {
    if (!isConfigured()) {
      return { ok: false, status: 503, error: 'Headscale não está configurado neste servidor.' };
    }
    let res;
    try {
      res = await fetchImpl(`${base}${path}`, {
        ...options,
        signal: AbortSignal.timeout(8_000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          ...(options.headers ?? {}),
        },
      });
    } catch {
      return { ok: false, status: 502, error: 'Não foi possível comunicar com o servidor Headscale.' };
    }
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Não foi possível comunicar com o servidor Headscale.' };
    }
    return { ok: true, data: await res.json() };
  };

  // Headscale 0.25+ exige o ID numérico do usuário em POST /api/v1/preauthkey
  const resolveUserId = async () => {
    if (/^\d+$/.test(String(defaultUser))) return String(defaultUser);
    const res = await hsFetch(`/api/v1/user?name=${encodeURIComponent(defaultUser)}`, { method: 'GET' });
    if (res.ok && Array.isArray(res.data?.users) && res.data.users.length > 0 && res.data.users[0].id !== undefined) {
      return String(res.data.users[0].id);
    }
    return String(defaultUser);
  };

  const listNodes = async () => {
    const res = await hsFetch('/api/v1/node', { method: 'GET' });
    if (!res.ok) return res;
    const nodes = (res.data.nodes ?? []).map((n) => ({
      id: String(n.id),
      name: String(n.givenName || n.name || 'Dispositivo'),
      ipAddresses: Array.isArray(n.ipAddresses) ? n.ipAddresses : [],
      online: Boolean(n.online),
      lastSeen: n.lastSeen ?? null,
    }));
    return { ok: true, nodes };
  };

  const createInviteKey = async ({ ttlHours = 24, reusable = false } = {}) => {
    const clampedHours = Math.max(1, Math.min(168, Number(ttlHours) || 24));
    const expiration = new Date(now() + clampedHours * 3600_000).toISOString();
    const userId = await resolveUserId();
    const res = await hsFetch('/api/v1/preauthkey', {
      method: 'POST',
      body: JSON.stringify({
        user: userId,
        reusable: Boolean(reusable),
        ephemeral: false,
        expiration,
      }),
    });
    if (!res.ok) return res;
    const key = res.data?.preAuthKey?.key;
    if (!key) return { ok: false, status: 502, error: 'Headscale não retornou uma chave válida.' };
    return {
      ok: true,
      invite: {
        key,
        expiresAt: res.data.preAuthKey.expiration ?? expiration,
        serverUrl: pub,
        commands: buildConnectCommands({ publicUrl: pub, key }),
      },
    };
  };

  const submitAccessRequest = ({ name, device = 'linux', note = '' } = {}) => {
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 40) : '';
    if (!cleanName) return { ok: false, status: 400, error: 'Informe seu nome para solicitar acesso.' };
    const pendingCount = [...requests.values()].filter((r) => r.status === 'pending').length;
    if (pendingCount >= MAX_PENDING_REQUESTS) {
      return { ok: false, status: 429, error: 'Muitas solicitações pendentes. Tente mais tarde.' };
    }

    pruneRequests();
    const id = crypto.randomBytes(8).toString('hex');
    const secret = crypto.randomBytes(16).toString('base64url');
    const entry = {
      id,
      secret,
      name: cleanName,
      device: DEVICES.has(device) ? device : 'linux',
      note: typeof note === 'string' ? note.trim().slice(0, 140) : '',
      status: 'pending',
      createdAt: now(),
      invite: null,
    };
    requests.set(id, entry);
    return {
      ok: true,
      secret,
      request: { id: entry.id, name: entry.name, device: entry.device, note: entry.note, status: entry.status, createdAt: entry.createdAt },
    };
  };

  const listAccessRequests = () =>
    [...requests.values()].map(({ id, name, device, note, status, createdAt }) => ({
      id,
      name,
      device,
      note,
      status,
      createdAt,
    }));

  const approveAccessRequest = async (requestId, { ttlHours = 24 } = {}) => {
    const entry = requests.get(requestId);
    if (!entry) return { ok: false, status: 404, error: 'Solicitação não encontrada.' };
    if (entry.status !== 'pending') return { ok: false, status: 400, error: 'Esta solicitação já foi decidida.' };

    const created = await createInviteKey({ ttlHours, reusable: false });
    if (!created.ok) return created;
    entry.status = 'approved';
    entry.invite = created.invite;
    return { ok: true, invite: created.invite };
  };

  const rejectAccessRequest = (requestId) => {
    const entry = requests.get(requestId);
    if (!entry) return { ok: false, status: 404, error: 'Solicitação não encontrada.' };
    if (entry.status !== 'pending') return { ok: false, status: 400, error: 'Esta solicitação já foi decidida.' };
    entry.status = 'rejected';
    entry.invite = null;
    return { ok: true };
  };

  const pollAccessRequest = (requestId, secret) => {
    const entry = requests.get(requestId);
    if (!entry || typeof secret !== 'string' || !safeEqual(entry.secret, secret)) {
      return { ok: false, status: 404, error: 'Solicitação não encontrada.' };
    }
    return {
      ok: true,
      status: entry.status,
      ...(entry.status === 'approved' && entry.invite ? { invite: entry.invite } : {}),
    };
  };

  return {
    isConfigured,
    listNodes,
    createInviteKey,
    submitAccessRequest,
    listAccessRequests,
    approveAccessRequest,
    rejectAccessRequest,
    pollAccessRequest,
  };
};
