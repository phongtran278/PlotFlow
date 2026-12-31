const decoder = new TextDecoder();

function decodeBase64Url(input) {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) throw new Error('Bad JWT encoding');
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export class AccessConfigError extends Error {
  constructor() { super('Cloudflare Access verification settings are missing or malformed'); }
}

export async function verifyAccessJwt(request, env, fetcher = fetch) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  const team = String(env.ACCESS_TEAM_DOMAIN || '').trim().replace(/\/$/, '');
  const audiences = String(env.ACCESS_AUD || '').split(',').map((item) => item.trim()).filter(Boolean);
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team) || !audiences.length) {
    throw new AccessConfigError();
  }
  const sections = token.split('.');
  if (sections.length !== 3) return null;
  try {
    const header = JSON.parse(decoder.decode(decodeBase64Url(sections[0])));
    const claims = JSON.parse(decoder.decode(decodeBase64Url(sections[1])));
    if (header.alg !== 'RS256' || !header.kid || typeof header.kid !== 'string') return null;
    const now = Math.floor(Date.now() / 1000);
    const audList = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== team || !audiences.some((aud) => audList.includes(aud)) || typeof claims.exp !== 'number'
        || now >= claims.exp || (claims.nbf !== undefined && now < claims.nbf)
        || !claims.sub || typeof claims.email !== 'string') return null;
    const keyResponse = await fetcher(team + '/cdn-cgi/access/certs');
    if (!keyResponse.ok) throw new Error('Unable to retrieve Access verification keys');
    const keys = await keyResponse.json();
    const jwk = keys.keys?.find((item) => item.kid === header.kid && item.kty === 'RSA' && (!item.alg || item.alg === 'RS256') && item.use !== 'enc');
    if (!jwk) return null;
    const publicKey = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const signedData = new TextEncoder().encode(sections[0] + '.' + sections[1]);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, decodeBase64Url(sections[2]), signedData);
    if (!valid) return null;
    return { id: claims.sub, email: claims.email.trim().toLowerCase(), expiresAt: claims.exp * 1000 };
  } catch {
    return null;
  }
}

export function configuredProjectRoles(env, projectId) {
  let permissions;
  try {
    permissions = JSON.parse(env.PROJECT_ACL_JSON || '{}');
  } catch {
    throw new Error('Invalid PROJECT_ACL_JSON configuration');
  }
  // Additional administrators are only permitted by the isolated VSP staging Worker.
  const roles = { ...permissions?.[projectId] };
  if (projectId === 'vinhomes-saigon-park' && env.PLOTFLOW_ISOLATED_VSP === '1' && env.STAGING_UI_ACCESS_AUD) {
    const admins = String(env.VSP_STAGING_ADMIN_EMAILS || '').split(/[\n,]/);
    for (const entry of admins) {
      const email = entry.trim().toLowerCase();
      if (email) roles[email] = 'admin';
    }
  }
  return roles;
}

export function projectRole(env, projectId, identity) {
  if (!identity?.email) return null;
  // Per-project, per-account explicit allowlist; no implicit public or wildcard roles.
  const role = configuredProjectRoles(env, projectId)[identity.email];
  if (role === 'admin' || role === 'editor') return role;

  if (projectId === 'vinhomes-saigon-park' && env.STAGING_UI_ACCESS_AUD) {
    const editors = String(env.VSP_STAGING_EDITOR_EMAILS || '').split(/[\n,]/);
    if (editors.some(email => email.trim().toLowerCase() === identity.email)) return 'editor';
  }

  return role === 'viewer' ? role : null;
}
