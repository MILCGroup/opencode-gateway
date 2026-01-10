import { describe, test, expect } from "bun:test"
import { generatePkce, encodeState, decodeState } from "../../src/core/auth.js"
import { STATE_TTL_MS } from "../../src/types.js"
import { createMockContext } from "../helpers/context.js"

describe("auth", () => {
  test("generatePkce returns verifier and challenge", () => {
    const pkce = generatePkce()
    expect(pkce.verifier).toBeTruthy()
    expect(pkce.challenge).toBeTruthy()
    expect(pkce.verifier.length).toBeGreaterThan(0)
    expect(pkce.challenge.length).toBeGreaterThan(0)
  })

  test("encodeState and decodeState roundtrip", () => {
    const payload = { verifier: "test-verifier", projectId: "test-project" }
    const encoded = encodeState(payload)
    const decoded = decodeState(encoded)

    expect(decoded).not.toBeNull()
    if (decoded) {
      expect(decoded.verifier).toBe(payload.verifier)
      expect(decoded.projectId).toBe(payload.projectId)
      expect(decoded.timestamp).toBeGreaterThan(0)
    }
  })

  test("decodeState rejects expired state", () => {
    const payload = { verifier: "test-verifier", projectId: "test-project" }
    const encoded = encodeState(payload)
    const decoded = decodeState(encoded)

    expect(decoded).not.toBeNull()

    const oldTimestamp = Date.now() - STATE_TTL_MS - 1000
    const oldPayload = { verifier: "test", projectId: "test", timestamp: oldTimestamp }
    const oldEncoded = Buffer.from(JSON.stringify(oldPayload), "utf8").toString("base64url")
    const oldDecoded = decodeState(oldEncoded)

    expect(oldDecoded).toBeNull()
  })

  test("decodeState rejects invalid state", () => {
    expect(decodeState("invalid-state")).toBeNull()
    expect(decodeState("")).toBeNull()
    expect(decodeState("not-base64")).toBeNull()
  })
})
