// Generates docs/api/ENDPOINTS.md — a readable list of every API in api/openapi.yaml.
// Usage: npm run api:docs   (never edit ENDPOINTS.md by hand; edit the spec and regenerate)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import yaml from 'js-yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = yaml.load(readFileSync(join(root, 'api/openapi.yaml'), 'utf8'));

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];
const refName = (s) => (s?.$ref ? s.$ref.split('/').pop() : null);

function schemaLabel(content) {
  if (!content) return '—';
  const [type, media] = Object.entries(content)[0];
  const s = media.schema ?? {};
  let label =
    refName(s) ??
    (s.type === 'array' && refName(s.items) ? `${refName(s.items)}[]` : null) ??
    (s.type === 'object' && s.properties
      ? `{ ${Object.keys(s.properties).join(', ')} }`
      : 'object');
  if (type === 'multipart/form-data')
    label = `form-data: ${Object.keys(s.properties ?? {}).join(', ')}`;
  return label;
}

function successOf(responses) {
  const [code, r] = Object.entries(responses).find(([c]) => c.startsWith('2')) ?? ['—', {}];
  return `${code} ${schemaLabel(r.content)}`.trim();
}

function errorsOf(responses) {
  return Object.keys(responses)
    .filter((c) => /^[45]/.test(c))
    .join(', ');
}

const byTag = new Map(spec.tags.map((t) => [t.name, { ...t, ops: [] }]));
let total = 0;
for (const [path, item] of Object.entries(spec.paths)) {
  const shared = item.parameters ?? [];
  for (const m of METHODS) {
    const op = item[m];
    if (!op) continue;
    total++;
    const params = [...shared, ...(op.parameters ?? [])].map((p) =>
      p.$ref ? spec.components.parameters[refName(p)] : p,
    );
    const query = params.filter((p) => p.in === 'query').map((p) => p.name);
    const idem = params.some((p) => p.in === 'header' && p.name === 'Idempotency-Key');
    const isPublic = Array.isArray(op.security) && op.security.length === 0;
    const auth = isPublic ? 'public' : op.security?.[0]?.paystackSignature ? 'signature' : 'bearer';
    byTag.get(op.tags[0]).ops.push({
      method: m.toUpperCase(),
      path,
      summary: op.summary ?? '',
      auth,
      idem,
      query,
      body: schemaLabel(op.requestBody?.content),
      ok: successOf(op.responses),
      errors: errorsOf(op.responses),
    });
  }
}

const esc = (s) => String(s).replace(/\|/g, '\\|');
const out = [];
out.push('# Orbyt API — endpoint list');
out.push('');
out.push(
  `> Generated from \`api/openapi.yaml\` (v${spec.info.version}) by \`npm run api:docs\`. **Do not edit by hand.**`,
);
out.push(
  '> Full request/response shapes: open `docs/api/orbyt-api.html`, or import `api/openapi.yaml` into Postman / Insomnia / Swagger Editor.',
);
out.push('');
out.push(`**${total} endpoints.** Base URL: \`https://<backend-host>/api/v1\`.`);
out.push('');
out.push('**Legend**');
out.push(
  '- **Auth:** `bearer` = `Authorization: Bearer <access token>`; `public` = no token; `signature` = Paystack HMAC header.',
);
out.push(
  '- **🔁** = send an `Idempotency-Key: <uuid>` header (state-changing / money calls; reuse the same key when retrying).',
);
out.push(
  '- **Errors** are `application/problem+json` with a machine-readable `code` (see `Problem` in the spec).',
);
out.push('- Money is integer **kobo** (₦1 = 100 kobo). Times are ISO 8601 with offset.');
out.push('');
out.push('## Contents');
for (const t of byTag.values())
  if (t.ops.length) out.push(`- [${t.name}](#${t.name}) (${t.ops.length})`);
out.push('');

for (const t of byTag.values()) {
  if (!t.ops.length) continue;
  out.push(`## ${t.name}`);
  if (t.description) out.push('', t.description);
  out.push('');
  out.push('| Method | Path | What it does | Auth | Request body | Success | Errors |');
  out.push('|---|---|---|---|---|---|---|');
  for (const o of t.ops) {
    const path = `\`${o.path}\`${o.query.length ? `<br>?${o.query.join('&')}` : ''}`;
    out.push(
      `| ${o.method}${o.idem ? ' 🔁' : ''} | ${esc(path)} | ${esc(o.summary)} | ${o.auth} | ${esc(o.body)} | ${esc(o.ok)} | ${o.errors || '—'} |`,
    );
  }
  out.push('');
}

writeFileSync(join(root, 'docs/api/ENDPOINTS.md'), out.join('\n'));
console.log(`wrote docs/api/ENDPOINTS.md (${total} endpoints)`);
