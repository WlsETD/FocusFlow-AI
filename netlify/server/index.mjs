import { existsSync } from 'node:fs';
import { main } from '../../backend/server.mjs';

const assetRoot = ['../../', './', '../']
  .map(path => new URL(path, import.meta.url))
  .find(root => existsSync(new URL('login-page/index.html', root)));

if (!assetRoot) throw new Error('FocusFlow login page is missing from the Netlify Server bundle');

await main({
  assetRoot,
  publicOrigin: process.env.PUBLIC_ORIGIN || process.env.URL || 'https://courageous-parfait-ba1f9a.netlify.app',
});
