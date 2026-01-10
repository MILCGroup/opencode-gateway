import { describe, test, expect, mock } from "bun:test"
import { handleAuthStart, handleAuthCallback } from "../../src/middleware/auth-flow.js"
import { createMockContext } from "../helpers/context.js"
import { encodeState } from "../../src/core/auth.js"
import { signSession } from "../../src/core/session.js"

describe("auth-flow", () => {
  describe("handleAuthStart", () => {
    test("returns OAuth URL with project ID", async () => {
      const ctx = createMockContext()
      const result = await handleAuthStart(ctx, "test-project")

      expect(result.url).toContain("https://accounts.google.com/o/oauth2/v2/auth")
      expect(result.url).toContain(`client_id=${ctx.config.googleClientId}`)
    })

    test("handles empty project ID", async () => {
      const ctx = createMockContext()
      const result = await handleAuthStart(ctx, "")

      expect(result.url).toBeTruthy()
      expect(result.url).toContain("https://accounts.google.com/o/oauth2/v2/auth")
    })
  })

  describe("handleAuthCallback", () => {
    test("returns success with cookie and redirect on valid exchange", async () => {
      const mockStorage = {
        save: mock(() => {}),
        load: () => null,
        delete: () => {},
      }

      const mockFetch = mock(async (url: string, options?: RequestInit) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(
            JSON.stringify({
              access_token: "access-token",
              refresh_token: "refresh-token",
              expires_in: 3600,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          )
        }
        if (url === "https://www.googleapis.com/oauth2/v1/userinfo?alt=json") {
          return new Response(
            JSON.stringify({ email: "test@example.com" }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          )
        }
        return new Response("Not found", { status: 404 })
      })

      const ctx = createMockContext({
        storage: mockStorage,
        fetch: mockFetch as typeof fetch,
      })

      const state = encodeState({ verifier: "test-verifier", projectId: "test-project" })
      const result = await handleAuthCallback(ctx, "test-code", state, "/dashboard")

      expect(result.success).toBe(true)
      expect(result.cookie).toBeTruthy()
      expect(result.cookie).toContain(ctx.config.sessionCookieName)
      expect(result.redirect).toBe("/dashboard")
      expect(mockStorage.save).toHaveBeenCalled()
    })

    test("returns error on invalid state", async () => {
      const ctx = createMockContext()
      const result = await handleAuthCallback(ctx, "test-code", "invalid-state")

      expect(result.success).toBe(false)
      expect(result.error).toBeTruthy()
      expect(result.cookie).toBeUndefined()
    })

    test("returns error on expired state", async () => {
      const ctx = createMockContext()
      const oldState = Buffer.from(
        JSON.stringify({
          verifier: "test",
          projectId: "test",
          timestamp: Date.now() - 11 * 60 * 1000,
        }),
        "utf8",
      ).toString("base64url")

      const result = await handleAuthCallback(ctx, "test-code", oldState)

      expect(result.success).toBe(false)
      expect(result.error).toBeTruthy()
    })

    test("uses default redirect when not provided", async () => {
      const mockStorage = {
        save: mock(() => {}),
        load: () => null,
        delete: () => {},
      }

      const mockFetch = mock(async (url: string) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(
            JSON.stringify({
              access_token: "access-token",
              refresh_token: "refresh-token",
              expires_in: 3600,
            }),
            { status: 200 },
          )
        }
        if (url === "https://www.googleapis.com/oauth2/v1/userinfo?alt=json") {
          return new Response(JSON.stringify({ email: "test@example.com" }), { status: 200 })
        }
        return new Response("Not found", { status: 404 })
      })

      const ctx = createMockContext({
        storage: mockStorage,
        fetch: mockFetch as typeof fetch,
      })

      const state = encodeState({ verifier: "test-verifier", projectId: "test-project" })
      const result = await handleAuthCallback(ctx, "test-code", state)

      expect(result.success).toBe(true)
      expect(result.redirect).toBe("/")
    })

    test("normalizes redirect path to start with /", async () => {
      const mockStorage = {
        save: mock(() => {}),
        load: () => null,
        delete: () => {},
      }

      const mockFetch = mock(async (url: string) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(
            JSON.stringify({
              access_token: "access-token",
              refresh_token: "refresh-token",
              expires_in: 3600,
            }),
            { status: 200 },
          )
        }
        if (url === "https://www.googleapis.com/oauth2/v1/userinfo?alt=json") {
          return new Response(JSON.stringify({ email: "test@example.com" }), { status: 200 })
        }
        return new Response("Not found", { status: 404 })
      })

      const ctx = createMockContext({
        storage: mockStorage,
        fetch: mockFetch as typeof fetch,
      })

      const state = encodeState({ verifier: "test-verifier", projectId: "test-project" })
      const result = await handleAuthCallback(ctx, "test-code", state, "dashboard")

      expect(result.success).toBe(true)
      expect(result.redirect).toBe("/")
    })

    test("returns error when OAuth exchange fails", async () => {
      const mockFetch = mock(async (url: string) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(
            JSON.stringify({ error: "invalid_grant", error_description: "Invalid code" }),
            { status: 400 },
          )
        }
        return new Response("Not found", { status: 404 })
      })

      const ctx = createMockContext({
        fetch: mockFetch as typeof fetch,
      })

      const state = encodeState({ verifier: "test-verifier", projectId: "test-project" })
      const result = await handleAuthCallback(ctx, "invalid-code", state)

      expect(result.success).toBe(false)
      expect(result.error).toBeTruthy()
    })

    test("returns error when refresh token is missing", async () => {
      const mockFetch = mock(async (url: string) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(
            JSON.stringify({
              access_token: "access-token",
              expires_in: 3600,
            }),
            { status: 200 },
          )
        }
        return new Response("Not found", { status: 404 })
      })

      const ctx = createMockContext({
        fetch: mockFetch as typeof fetch,
      })

      const state = encodeState({ verifier: "test-verifier", projectId: "test-project" })
      const result = await handleAuthCallback(ctx, "test-code", state)

      expect(result.success).toBe(false)
      expect(result.error).toContain("Missing refresh token")
    })

    test("creates secure cookie when cookieSecure is true", async () => {
      const mockStorage = {
        save: mock(() => {}),
        load: () => null,
        delete: () => {},
      }

      const mockFetch = mock(async (url: string) => {
        if (url === "https://oauth2.googleapis.com/token") {
          return new Response(
            JSON.stringify({
              access_token: "access-token",
              refresh_token: "refresh-token",
              expires_in: 3600,
            }),
            { status: 200 },
          )
        }
        if (url === "https://www.googleapis.com/oauth2/v1/userinfo?alt=json") {
          return new Response(JSON.stringify({ email: "test@example.com" }), { status: 200 })
        }
        return new Response("Not found", { status: 404 })
      })

      const ctx = createMockContext({
        storage: mockStorage,
        fetch: mockFetch as typeof fetch,
        config: {
          ...createMockContext().config,
          cookieSecure: true,
        },
      })

      const state = encodeState({ verifier: "test-verifier", projectId: "test-project" })
      const result = await handleAuthCallback(ctx, "test-code", state)

      expect(result.success).toBe(true)
      expect(result.cookie).toContain("Secure")
    })
  })
})
