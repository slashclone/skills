---
name: mcp-connector-ready-check
description: Check whether a remote MCP server URL can be added as a custom connector in ChatGPT and in Claude (claude.ai, the desktop app, Claude Code). Use when someone asks "will my MCP server work in ChatGPT?", is about to submit a connector, or a connector fails to connect.
---

> From [SlashClone](https://slashclone.dev/@slashclone/mcp-connector-ready-check): install it in one step, see what it can touch, and clone your own version there.

# Is this MCP server ready to be a connector?

ChatGPT and Claude both add remote MCP servers as custom connectors with OAuth. Both discover everything from public endpoints first, so most failures show up before anyone signs in.

## Steps

1. Ask for the server URL if you do not have it (for example `https://mcp.example.com/mcp`).
2. Run the check:

   ```
   node scripts/check-connector.mjs <server-url>
   ```

   It only reads public discovery endpoints and makes one unauthenticated request to the server. It sends no token and registers no client unless the user adds `--register`, which creates one throwaway client the way ChatGPT does (an outside https redirect, a secret-based auth method) to prove registration works.

3. Read the result to the user as a short list: each check, pass or fail, and for each failure the fix from the table below. Do not paste the raw JSON.

## What the checks mean

| Check                                                                                                                                                   | Why clients need it                                  | Usual fix                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| 401 with `WWW-Authenticate: Bearer resource_metadata=...`                                                                                               | How a client finds the auth setup                    | Return the challenge on every unauthenticated request                        |
| Protected resource metadata (RFC 9728) with `resource` and `authorization_servers`                                                                      | Points to the authorization server                   | Serve `/.well-known/oauth-protected-resource`                                |
| Authorization server metadata (RFC 8414) with `issuer`, `authorization_endpoint`, `token_endpoint`                                                      | Where to sign in and get tokens                      | Serve `/.well-known/oauth-authorization-server` on the issuer                |
| `code_challenge_methods_supported` includes `S256`                                                                                                      | ChatGPT refuses servers without it                   | Support PKCE S256 and say so                                                 |
| `registration_endpoint` (RFC 7591), or `client_id_metadata_document_supported`                                                                          | Lets the client register itself, no manual client ID | Add dynamic client registration                                              |
| Registration accepts an outside https redirect (ChatGPT uses one on chatgpt.com) and `token_endpoint_auth_method` other than `none` (with `--register`) | ChatGPT registers its own callback                   | Accept https redirects; issue a public client when asked for a secret method |

## Beyond discovery

The script cannot check these; mention them:

- ChatGPT treats tools without `readOnlyHint: true` as write actions and asks before each call. Annotate read-only tools.
- `search` and `fetch` tools are needed only for ChatGPT deep research, not for a custom connector.
- Plan limits change often: check OpenAI's and Anthropic's help pages for who can add custom connectors.
