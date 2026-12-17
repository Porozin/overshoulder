import crypto from 'node:crypto';
import { browsePlex, resolvePlexStream } from './connectors/plex.js';
import { browseFtp, openFtpStream, sanitizeFtpPath } from './connectors/ftp.js';

export const BRIDGE_KINDS = ['jellyfin', 'plex', 'webdav', 'ftp'];
const PLAYABLE_EXT_RE = /\.(mp4|webm|mkv|m4v|ogv|ogg|m3u8|mp3|wav)$/i;
const SAFE_JELLYFIN_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const BLOCKED_HOSTS = new Set(['headscale', 'livekit', 'metadata.google.internal']);

const isBlockedHost = (hostname) => {
  const h = hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(h)) return true;
  if (/^169\.254\./.test(h)) return true; // cloud metadata link-local
  return false;
};

const safeDecode = (s) => {
  try { return decodeURIComponent(s); } catch { return null; }
};

export const normalizeRelativePath = (rawPath) => {
  if (typeof rawPath !== 'string') return null;
  const cleaned = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned) return '';
  const rawSegments = cleaned.split('/').filter(Boolean);
  const out = [];
  for (const seg of rawSegments) {
    const decoded = safeDecode(seg);
    if (decoded === null) return null;
    if (decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\')) return null;
    out.push(encodeURIComponent(decoded));
  }
  return out.join('/');
};

export const parseWebDavPropfind = (xml, currentHref = '/', basePath = '') => {
  if (typeof xml !== 'string') return [];
  const items = [];
  const normCurrent = currentHref.replace(/\/+$/, '');
  const normBase = basePath.replace(/\/+$/, '');
  const responseRe = /<(?:\w+:)?response\b[^>]*>([\s\S]*?)<\/(?:\w+:)?response>/gi;
  let match;
  while ((match = responseRe.exec(xml)) !== null) {
    const block = match[1];
    const hrefMatch = block.match(/<(?:\w+:)?href\b[^>]*>([\s\S]*?)<\/(?:\w+:)?href>/i);
    if (!hrefMatch) continue;
    let href = hrefMatch[1].trim();
    if (/^https?:\/\//i.test(href)) {
      try { href = new URL(href).pathname; } catch { continue; }
    }
    const normHref = href.replace(/\/+$/, '');
    if (normHref === normCurrent) continue;

    const isCollection = /<(?:\w+:)?collection\b/i.test(block) || href.endsWith('/');
    const rawLeaf = normHref.split('/').filter(Boolean).pop() || '';
    const leaf = safeDecode(rawLeaf);
    if (!leaf) continue;
    if (!isCollection && !PLAYABLE_EXT_RE.test(leaf)) continue;

    let relId = normHref;
    if (normBase && relId.startsWith(`${normBase}/`)) {
      relId = relId.slice(normBase.length + 1);
    } else {
      relId = relId.replace(/^\/+/, '');
    }

    items.push({
      id: relId,
      name: leaf,
      type: isCollection ? 'folder' : 'video',
    });
  }
  return items;
};

const toPublicSource = (s) => ({
  id: s.id,
  kind: s.kind,
  label: s.label,
  createdAt: s.createdAt,
});

const authHeadersFor = (source) => {
  if (source.kind === 'jellyfin' && source.token) {
    return { 'X-Emby-Token': source.token };
  }
  if (source.kind === 'webdav' && source.username) {
    const encoded = Buffer.from(`${source.username}:${source.password ?? ''}`).toString('base64');
    return { Authorization: `Basic ${encoded}` };
  }
  return {};
};

export const createMediaBridge = ({ fetchImpl = fetch } = {}) => {
  const sources = new Map();

  const registerSource = ({ ownerId, kind, label, baseUrl, token = '', username = '', password = '' }) => {
    if (!BRIDGE_KINDS.includes(kind)) return { ok: false, status: 400, error: 'Tipo de fonte de mídia inválido.' };
    if (typeof baseUrl !== 'string' || !baseUrl.trim()) return { ok: false, status: 400, error: 'Endereço da fonte inválido.' };

    let parsed;
    try {
      parsed = new URL(baseUrl.trim());
    } catch {
      return { ok: false, status: 400, error: 'Endereço da fonte inválido.' };
    }
    const allowedProtocols = kind === 'ftp' ? ['ftp:'] : ['https:', 'http:'];
    if (!allowedProtocols.includes(parsed.protocol)) {
      return { ok: false, status: 400, error: 'Use HTTP ou HTTPS para a fonte de mídia.' };
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash || isBlockedHost(parsed.hostname)) {
      return { ok: false, status: 400, error: 'Endereço da fonte inválido.' };
    }

    const id = crypto.randomBytes(8).toString('hex');
    const source = {
      id,
      ownerId,
      kind,
      label: (typeof label === 'string' && label.trim() ? label.trim() : parsed.hostname).slice(0, 60),
      baseUrl: parsed.toString().replace(/\/+$/, ''),
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : (kind === 'ftp' ? 21 : undefined),
      token: typeof token === 'string' ? token.trim() : '',
      username: typeof username === 'string' ? username.trim() : '',
      password: typeof password === 'string' ? password : '',
      createdAt: Date.now(),
    };
    sources.set(id, source);
    return { ok: true, source: toPublicSource(source) };
  };

  const listSources = (ownerId) =>
    [...sources.values()].filter((s) => s.ownerId === ownerId).map(toPublicSource);

  const removeSource = (sourceId, ownerId) => {
    const s = sources.get(sourceId);
    if (!s || s.ownerId !== ownerId) return false;
    sources.delete(sourceId);
    return true;
  };

  const browse = async (sourceId, ownerId, { path: relPath = '', parentId = null } = {}) => {
    const source = sources.get(sourceId);
    if (!source || source.ownerId !== ownerId) {
      return { ok: false, status: 404, error: 'Fonte de mídia não encontrada.' };
    }

    if (source.kind === 'jellyfin') {
      const q = new URLSearchParams({
        Recursive: 'false',
        Fields: 'RunTimeTicks',
        ...(parentId && SAFE_JELLYFIN_ID_RE.test(parentId) ? { ParentId: parentId } : {}),
      });
      let res;
      try {
        res = await fetchImpl(`${source.baseUrl}/Items?${q}`, {
          headers: authHeadersFor(source),
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        return { ok: false, status: 502, error: 'Não foi possível consultar o servidor Jellyfin.' };
      }
      if (!res.ok) return { ok: false, status: 502, error: 'Não foi possível consultar o servidor Jellyfin.' };
      const data = await res.json();
      const items = (data.Items ?? []).map((item) => ({
        id: String(item.Id),
        name: String(item.Name ?? 'Sem título'),
        type: ['Folder', 'CollectionFolder', 'Series', 'Season', 'UserView'].includes(item.Type) ? 'folder' : 'video',
        durationSec: item.RunTimeTicks ? Math.round(item.RunTimeTicks / 10_000_000) : null,
      }));
      return { ok: true, items };
    }

    if (source.kind === 'webdav') {
      const safePath = normalizeRelativePath(relPath);
      if (safePath === null) return { ok: false, status: 400, error: 'Caminho inválido.' };
      const targetUrl = safePath ? `${source.baseUrl}/${safePath}` : `${source.baseUrl}/`;
      let res;
      try {
        res = await fetchImpl(targetUrl, {
          method: 'PROPFIND',
          headers: { ...authHeadersFor(source), Depth: '1' },
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        });
      } catch {
        return { ok: false, status: 502, error: 'Não foi possível listar o servidor WebDAV/Nextcloud.' };
      }
      if (!res.ok) return { ok: false, status: 502, error: 'Não foi possível listar o servidor WebDAV/Nextcloud.' };
      const xml = await res.text();
      return { ok: true, items: parseWebDavPropfind(xml, new URL(targetUrl).pathname, new URL(source.baseUrl).pathname) };
    }

    if (source.kind === 'plex') {
      return await browsePlex(source, { parentId, fetchImpl });
    }

    if (source.kind === 'ftp') {
      return await browseFtp(source, { path: relPath || '/' });
    }

    return { ok: false, status: 400, error: 'Listagem não disponível para este tipo de fonte.' };
  };

  const resolveStreamRequest = (sourceId, itemPathOrId) => {
    const source = sources.get(sourceId);
    if (!source) return { ok: false, status: 404, error: 'Fonte de mídia não encontrada.' };

    if (source.kind === 'jellyfin') {
      if (typeof itemPathOrId !== 'string' || !SAFE_JELLYFIN_ID_RE.test(itemPathOrId)) {
        return { ok: false, status: 400, error: 'Item do Jellyfin inválido.' };
      }
      return {
        ok: true,
        transport: 'http',
        url: `${source.baseUrl}/Videos/${itemPathOrId}/stream?static=true`,
        headers: authHeadersFor(source),
      };
    }

    if (source.kind === 'plex') {
      const normalizedKey = itemPathOrId.startsWith('/') ? itemPathOrId : `/${itemPathOrId}`;
      const res = resolvePlexStream(source, normalizedKey);
      return res.ok ? { ...res, transport: 'http' } : res;
    }

    if (source.kind === 'ftp') {
      const safe = sanitizeFtpPath(itemPathOrId);
      if (!safe) return { ok: false, status: 400, error: 'Caminho de arquivo inválido.' };
      return { ok: true, transport: 'ftp', source, filePath: safe };
    }

    const safePath = normalizeRelativePath(itemPathOrId);
    if (!safePath) return { ok: false, status: 400, error: 'Caminho de arquivo inválido.' };
    return {
      ok: true,
      transport: 'http',
      url: `${source.baseUrl}/${safePath}`,
      headers: authHeadersFor(source),
    };
  };

  return { registerSource, listSources, removeSource, browse, resolveStreamRequest, openFtpStream };
};
