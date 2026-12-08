import { main } from '../../backend/server.mjs';

await main({
  publicOrigin: process.env.PUBLIC_ORIGIN || process.env.URL || 'https://focusflow-ai-42k8.netlify.app',
});
