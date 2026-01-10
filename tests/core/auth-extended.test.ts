import { describe, test, expect } from "bun:test"
import { authorizeGoogle, generatePkce } from "../../src/core/auth.js"
import { createMockContext } from "../helpers/context.js"

describe("auth extended", () => {
  describe("generatePkce", () => {
    test("generates unique verifiers on each call", () => {
      const pkce1 = generatePkce()
      const pkce2 = generatePkce()

      expect(pkce1.verifier).not.toBe(pkce2.verifier)
      expect(pkce1.challenge).not.toBe(pkce2.challenge)
    })

    test("generates verifier and challenge of correct format", () => {
      const pkce = generatePkce()

      expect(pkce.verifier).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(pkce.challenge).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(pkce.verifier.length).toBeGreaterThan(20)
      expect(pkce.challenge.length).toBeGreaterThan(20)
    })
  })

  describe("authorizeGoogle", () => {
    test("generates correct OAuth URL", async () => {
      const ctx = createMockContext()
      const result = await authorizeGoogle(ctx, "test-project")

      expect(result.url).toContain("https://accounts.google.com/o/oauth2/v2/auth")
      expect(result.url).toContain(`client_id=${ctx.config.googleClientId}`)
      expect(result.url).toContain("response_type=code")
      expect(result.url).toContain(`redirect_uri=${encodeURIComponent(ctx.config.googleRedirectUri)}`)
      expect(result.url).toContain("code_challenge_method=S256")
      expect(result.url).toContain("access_type=offline")
      expect(result.url).toContain("prompt=consent")
      expect(result.verifier).toBeTruthy()
      expect(result.projectId).toBe("test-project")
    })

    test("includes correct scopes in URL", async () => {
      const ctx = createMockContext()
      const result = await authorizeGoogle(ctx)

      expect(result.url).toContain("scope=")
      expect(result.url).toContain("cloud-platform")
      expect(result.url).toContain("userinfo.email")
      expect(result.url).toContain("userinfo.profile")
    })

    test("uses empty projectId when not provided", async () => {
      const ctx = createMockContext()
      const result = await authorizeGoogle(ctx)

      expect(result.projectId).toBe("")
    })

    test("generates unique state for each call", async () => {
      const ctx = createMockContext()
      const result1 = await authorizeGoogle(ctx, "project1")
      const result2 = await authorizeGoogle(ctx, "project2")

      const state1 = new URL(result1.url).searchParams.get("state")
      const state2 = new URL(result2.url).searchParams.get("state")

      expect(state1).not.toBe(state2)
    })

    test("includes code_challenge in URL", async () => {
      const ctx = createMockContext()
      const result = await authorizeGoogle(ctx)

      const url = new URL(result.url)
      const codeChallenge = url.searchParams.get("code_challenge")

      expect(codeChallenge).toBeTruthy()
      expect(codeChallenge).toMatch(/^[A-Za-z0-9_-]+$/)
    })
  })
})
