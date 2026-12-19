const issuer = "https://token.actions.githubusercontent.com";
const repo = "GustavoMissawa/antropologo-rpg-map";
const repositoryId = "1459462303";
const ownerId = "61146194";

export type CleanupCaller = {
  audience: string;
  ref: string;
  events: readonly string[];
};

export const cleanupCaller: CleanupCaller = {
  audience: "https://antrobologorpg.guss04.chatgpt.site/api/internal/demo-cleanup",
  ref: "refs/heads/main",
  events: ["schedule", "workflow_dispatch"],
};

type SigningKey = JsonWebKey & { kid?: string };
let keyCache: { until: number; request: Promise<SigningKey[]> } | undefined;

function readGitHubKeys() {
  const now = Date.now();
  if (!keyCache || keyCache.until <= now) {
    const request = fetch(issuer + "/.well-known/jwks", {
      signal: AbortSignal.timeout(5000), redirect: "manual",
    }).then(async response => {
      if (!response.ok) throw new Error("GitHub signing keys unavailable");
      const { keys } = await response.json() as { keys?: SigningKey[] };
      if (!Array.isArray(keys)) throw new Error("Invalid GitHub signing keys");
      return keys;
    }).catch(error => {
      if (keyCache?.request === request) keyCache = undefined;
      throw error;
    });
    keyCache = { until: now + 60_000, request };
  }
  return keyCache.request;
}

function decode(segment: string) {
  return Uint8Array.from(atob(segment.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
}

function decodeObject(segment: string): Record<string, unknown> {
  const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(decode(segment)));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid token");
  return value;
}

export async function verifyCleanupCaller(
  authorization: string | null,
  caller: CleanupCaller = cleanupCaller,
  getKeys = readGitHubKeys,
  now = Math.floor(Date.now() / 1000),
) {
  if (!authorization || authorization.length > 6000) return null;
  const parts = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(authorization);
  if (!parts) return null;
  const [, header, payload, signature] = parts;
  let kid: unknown, claims: Record<string, unknown>, signatureBytes: Uint8Array<ArrayBuffer>;
  try {
    const decoded = decodeObject(header);
    if (decoded.alg !== "RS256") return null;
    kid = decoded.kid;
    claims = decodeObject(payload);
    signatureBytes = decode(signature);
  } catch {
    return null;
  }
  const { iat, nbf, exp, run_id, event_name } = claims;
  const workflow = repo + "/.github/workflows/demo-cleanup.yml@" + caller.ref;
  if (typeof kid !== "string" || !/^[-\w]{1,128}$/.test(kid) ||
      claims.iss !== issuer || claims.aud !== caller.audience ||
      claims.repository_id !== repositoryId || claims.repository_owner_id !== ownerId ||
      claims.workflow_ref !== workflow || claims.ref !== caller.ref ||
      claims.runner_environment !== "github-hosted" ||
      typeof event_name !== "string" || !caller.events.includes(event_name) ||
      typeof run_id !== "string" || !/^\d{1,30}$/.test(run_id) ||
      typeof iat !== "number" || !Number.isSafeInteger(iat) || iat > now + 30 ||
      typeof nbf !== "number" || !Number.isSafeInteger(nbf) || nbf > now + 30 ||
      typeof exp !== "number" || !Number.isSafeInteger(exp) || exp <= now || exp <= iat || exp - iat > 600) {
    return null;
  }
  const key = (await getKeys()).find(jwk => jwk.kid === kid && jwk.kty === "RSA" &&
    (!jwk.alg || jwk.alg === "RS256") && (!jwk.use || jwk.use === "sig"));
  if (!key) return null;
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const publicKey = await crypto.subtle.importKey("jwk", key, algorithm, false, ["verify"]);
  const valid = await crypto.subtle.verify(algorithm, publicKey, signatureBytes, new TextEncoder().encode(header + "." + payload));
  return valid ? run_id : null;
}
