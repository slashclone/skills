#!/usr/bin/env node
// Checks a remote MCP server's public OAuth discovery against what ChatGPT and Claude
// custom connectors ask for. Reads public endpoints only. Node 18+, no dependencies.
// Usage: node scripts/check-connector.mjs <server-url> [--register]

const [, , target, flag] = process.argv;
if (!target) {
  console.error("Usage: node scripts/check-connector.mjs <server-url> [--register]");
  process.exit(2);
}
const server = new URL(target);
const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: Boolean(ok), detail });

/** fetch with one retry: a dropped connection should not read as a failed check. */
async function get(url, init = {}) {
  const once = () => fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  return once().catch(() => once());
}

async function getJson(url) {
  const res = await get(url, { headers: { accept: "application/json" } });
  if (!res.ok) return { status: res.status, body: null };
  return { status: res.status, body: await res.json().catch(() => null) };
}

// 1. The unauthenticated challenge.
let metadataUrl = new URL("/.well-known/oauth-protected-resource", server).href;
try {
  const res = await get(server, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "connector-check", version: "0.1.0" },
      },
    }),
  });
  const header = res.headers.get("www-authenticate") ?? "";
  const pointed = /resource_metadata="([^"]+)"/.exec(header)?.[1];
  if (pointed) metadataUrl = pointed;
  check(
    "401 with a Bearer resource_metadata challenge",
    res.status === 401 && pointed,
    `status ${res.status}`,
  );
} catch (error) {
  check("server reachable", false, String(error));
}

// 2. Protected resource metadata.
const prm = await getJson(metadataUrl).catch(() => ({ body: null }));
check(
  "protected resource metadata",
  prm.body?.resource && prm.body?.authorization_servers?.length,
  metadataUrl,
);
const issuer = prm.body?.authorization_servers?.[0];

// 3. Authorization server metadata.
let asm = null;
if (issuer) {
  for (const path of [
    "/.well-known/oauth-authorization-server",
    "/.well-known/openid-configuration",
  ]) {
    const found = await getJson(new URL(path, issuer)).catch(() => ({ body: null }));
    if (found.body) {
      asm = found.body;
      break;
    }
  }
}
check(
  "authorization server metadata",
  asm?.issuer && asm?.authorization_endpoint && asm?.token_endpoint,
  issuer ?? "no issuer",
);
check("PKCE S256", asm?.code_challenge_methods_supported?.includes("S256"));
check(
  "self registration (DCR or client metadata documents)",
  asm?.registration_endpoint || asm?.client_id_metadata_document_supported,
);

// 4. Optional: prove registration with a ChatGPT-style client.
if (flag === "--register" && asm?.registration_endpoint) {
  const res = await get(asm.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "connector-check",
      redirect_uris: ["https://client.example.com/oauth/callback"],
      token_endpoint_auth_method: "client_secret_post",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    }),
  });
  check(
    "registers a client with an https redirect and a secret method",
    res.status === 201 || res.status === 200,
    `status ${res.status}`,
  );
}

for (const r of results)
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  (${r.detail})` : ""}`);
process.exitCode = results.every((r) => r.ok) ? 0 : 1;
