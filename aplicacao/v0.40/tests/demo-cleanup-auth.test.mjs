import test from "node:test";
import assert from "node:assert/strict";
import { cleanupCaller, verifyCleanupCaller } from "../lib/demo-cleanup-auth.ts";

test("a limpeza aceita somente credenciais assinadas do workflow e repositório autorizados", async () => {
  const now = 1797658800;
  const algorithm = {
    name: "RSASSA-PKCS1-v1_5", modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256",
  };
  const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const key = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "qa" };
  const workflow = "GustavoMissawa/antropologo-rpg-map/.github/workflows/demo-cleanup.yml@refs/heads/main";
  const claims = {
    iss: "https://token.actions.githubusercontent.com", aud: cleanupCaller.audience,
    repository_id: "1459462303", repository_owner_id: "61146194", workflow_ref: workflow,
    ref: "refs/heads/main", runner_environment: "github-hosted", event_name: "schedule",
    run_id: "12345", iat: now - 5, nbf: now - 5, exp: now + 295,
  };
  const verify = authorization => verifyCleanupCaller(authorization, cleanupCaller, async () => [key], now);
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  async function token(overrides = {}, header = { alg: "RS256", kid: "qa" }) {
    const body = encode(header) + "." + encode({ ...claims, ...overrides });
    const signature = await crypto.subtle.sign(algorithm, pair.privateKey, new TextEncoder().encode(body));
    return "Bearer " + body + "." + Buffer.from(signature).toString("base64url");
  }
  const valid = await token();
  assert.equal(await verify(valid), "12345");
  assert.equal(await verify(await token({ event_name: "workflow_dispatch" })), "12345");
  assert.equal(await verify(null), null);
  assert.equal(await verify(await token({ aud: "qa" })), null);
  assert.equal(await verify(await token({ repository_id: "123" })), null);
  assert.equal(await verify(await token({ workflow_ref: workflow.replace("demo-cleanup", "outra") })), null);
  assert.equal(await verify(await token({ ref: "refs/heads/dev" })), null);
  assert.equal(await verify(await token({ event_name: "pull_request" })), null);
  assert.equal(await verify(await token({ exp: now })), null);
  assert.equal(await verify(await token({ nbf: now + 60 })), null);
  assert.equal(await verify(await token({}, { alg: "none", kid: "qa" })), null);
  const [header, payload, signature] = valid.split(".");
  const invalid = (signature[0] === "A" ? "B" : "A") + signature.slice(1);
  assert.equal(await verify([header, payload, invalid].join(".")), null);
});
