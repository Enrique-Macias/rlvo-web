import type { Env } from './config.ts';
import { generic, headers } from './render.ts';
import { stagingOrigin } from './staging-policy.ts';

export const AASA_PATH = '/.well-known/apple-app-site-association';
export const ASSETLINKS_PATH = '/.well-known/assetlinks.json';
const IOS_APP_ID = /^[A-Z0-9]{10}\.[A-Za-z0-9.-]+$/;
const ANDROID_PACKAGE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const SHA256 = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
// Public React Native template key: never authorize an app signed with this key.
const DEBUG_SHA256 = 'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';

function list(value: string | undefined, pattern: RegExp, forbidden?: string): string[] | null {
  if (typeof value !== 'string' || /[\r\n]/.test(value)) return null;
  const items = value.split(',').map(item => item.trim());
  if (items.some(item => !pattern.test(item) || item === forbidden)) return null;
  return [...new Set(items)];
}

/** Exact, independent documents. Never fetch assets, preview data or Images; never log configuration. */
export function associationResponse(request: Request, env: Env): Response {
  const head = request.method === 'HEAD';
  if (request.method !== 'GET' && !head) return generic(405);
  if (env.SHARE_LINKS_ENABLED !== 'true' || env.SHARE_LINKS_ENV !== 'staging' ||
      !stagingOrigin(env.SHARE_LINKS_PUBLIC_ORIGIN)) return generic(404, head);

  let body: unknown;
  const path = new URL(request.url).pathname;
  if (path === AASA_PATH) {
    const appIDs = list(env.SHARE_LINKS_IOS_APP_IDS, IOS_APP_ID);
    if (!appIDs) return generic(404, head);
    body = { applinks: { details: [{ appIDs, components: [
      { '/': '/p/' + '?'.repeat(22), comment: 'publicacion' },
      { '/': '/u/' + '?'.repeat(22), comment: 'perfil' },
    ] }] } };
  } else if (path === ASSETLINKS_PATH) {
    const name = env.SHARE_LINKS_ANDROID_PACKAGE;
    const fingerprints = list(env.SHARE_LINKS_ANDROID_SHA256, SHA256, DEBUG_SHA256);
    if (typeof name !== 'string' || /[\r\n]/.test(name) || !ANDROID_PACKAGE.test(name) || !fingerprints)
      return generic(404, head);
    body = [{ relation: ['delegate_permission/common.handle_all_urls'], target: {
      namespace: 'android_app', package_name: name, sha256_cert_fingerprints: fingerprints,
    } }];
  } else return generic(404, head);

  const h = headers();
  h.set('Content-Type', 'application/json');
  h.set('Cache-Control', 'public, max-age=300');
  return new Response(head ? null : JSON.stringify(body), { status: 200, headers: h });
}
