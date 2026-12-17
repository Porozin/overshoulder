const BLOCKED_HOSTS = new Set(['headscale', 'livekit', 'metadata.google.internal']);
const SAFE_PLEX_KEY_RE = /^\d{1,16}$/;
const FOLDER_TYPES = new Set(['show', 'season', 'collection', 'artist', 'album', 'folder']);
const PLAYABLE_TYPES = new Set(['movie', 'episode', 'clip', 'track']);
const PART_PREFIX = '/library/parts/';

const isBlockedHost = (hostname) => {
  const h = hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(h)) return true;
  if (/^169\.254\./.test(h)) return true;
  return false;
};

const normalizeBaseUrl = (baseUrl) => {
  if (typeof baseUrl !== 'string' || !baseUrl.trim()) return null;
  let parsed;
  try {
    parsed = new URL(baseUrl.trim());
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) return null;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
  if (isBlockedHost(parsed.hostname)) return null;
  return parsed.toString().replace(/\/+$/, '');
};

const hasUnsafeKeyChars = (s) =>
  s.includes('..') ||
  s.includes('\\') ||
  s.includes('?') ||
  s.includes('#') ||
  /[\r\n\0]/.test(s);

/**
 * Browse Plex Media Server library sections, section items, or metadata children.
 */
export const browsePlex = async (source, { parentId = null, fetchImpl = fetch } = {}) => {
  const baseUrl = normalizeBaseUrl(source?.baseUrl);
  if (!baseUrl) {
    return { ok: false, status: 400, error: 'Endereço do servidor Plex inválido.' };
  }

  let endpoint;
  const hasParent = parentId !== undefined && parentId !== null && parentId !== '';
  if (!hasParent) {
    endpoint = `${baseUrl}/library/sections`;
  } else if (typeof parentId === 'string' && parentId.startsWith('sec:')) {
    const secId = parentId.slice(4);
    if (!SAFE_PLEX_KEY_RE.test(secId)) {
      return { ok: false, status: 400, error: 'Seção do Plex inválida.' };
    }
    endpoint = `${baseUrl}/library/sections/${secId}/all`;
  } else if (typeof parentId === 'string' && SAFE_PLEX_KEY_RE.test(parentId)) {
    endpoint = `${baseUrl}/library/metadata/${parentId}/children`;
  } else {
    return { ok: false, status: 400, error: 'Identificador do Plex inválido.' };
  }

  const token = typeof source?.token === 'string' ? source.token.trim() : '';
  const headers = {
    Accept: 'application/json',
    ...(token ? { 'X-Plex-Token': token } : {}),
  };

  let res;
  try {
    res = await fetchImpl(endpoint, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, status: 502, error: 'Não foi possível consultar o servidor Plex.' };
  }
  if (!res.ok) {
    return { ok: false, status: 502, error: 'Não foi possível consultar o servidor Plex.' };
  }

  let data;
  try {
    data = await res.json();
  } catch {
    return { ok: false, status: 502, error: 'Resposta inválida do servidor Plex.' };
  }

  const container = data?.MediaContainer ?? {};
  if (!hasParent) {
    const dirs = Array.isArray(container.Directory) ? container.Directory : [];
    const items = dirs.map((dir) => ({
      id: `sec:${String(dir.key ?? '')}`,
      name: String(dir.title ?? 'Sem título'),
      type: 'folder',
      durationSec: null,
      partKey: null,
    }));
    return { ok: true, items };
  }

  const metadata = Array.isArray(container.Metadata) ? container.Metadata : [];
  const items = metadata.map((item) => {
    const rawPartKey = item?.Media?.[0]?.Part?.[0]?.key;
    const partKey =
      typeof rawPartKey === 'string' && rawPartKey.startsWith(PART_PREFIX) ? rawPartKey : null;
    const isFolder = FOLDER_TYPES.has(item?.type) || (!partKey && !PLAYABLE_TYPES.has(item?.type));
    const durationSec =
      typeof item?.duration === 'number' && Number.isFinite(item.duration)
        ? Math.round(item.duration / 1000)
        : null;
    return {
      id: String(item?.ratingKey ?? ''),
      name: String(item?.title ?? 'Sem título'),
      type: isFolder ? 'folder' : 'video',
      durationSec,
      partKey,
    };
  });

  return { ok: true, items };
};

/**
 * Resolve a validated Plex part key into a direct stream URL and auth headers.
 */
export const resolvePlexStream = (source, itemKey) => {
  const baseUrl = normalizeBaseUrl(source?.baseUrl);
  if (!baseUrl) {
    return { ok: false, status: 400, error: 'Endereço do servidor Plex inválido.' };
  }
  if (typeof itemKey !== 'string' || !itemKey.startsWith(PART_PREFIX) || itemKey.length <= PART_PREFIX.length) {
    return { ok: false, status: 400, error: 'Caminho de mídia do Plex inválido.' };
  }
  if (hasUnsafeKeyChars(itemKey)) {
    return { ok: false, status: 400, error: 'Caminho de mídia do Plex inválido.' };
  }

  let decoded;
  try {
    decoded = decodeURIComponent(itemKey);
  } catch {
    return { ok: false, status: 400, error: 'Caminho de mídia do Plex inválido.' };
  }
  if (hasUnsafeKeyChars(decoded)) {
    return { ok: false, status: 400, error: 'Caminho de mídia do Plex inválido.' };
  }

  const token = typeof source?.token === 'string' ? source.token.trim() : '';
  return {
    ok: true,
    url: `${baseUrl}${itemKey}`,
    headers: token ? { 'X-Plex-Token': token } : {},
  };
};
