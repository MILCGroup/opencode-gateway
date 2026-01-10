import { describe, test, expect } from "bun:test"
import { isPublicPath, isSSERequest, checkAuthentication, applyCors } from "../../src/core/proxy.js"
import { createMockContext } from "../helpers/context.js"
import { signSession } from "../../src/core/session.js"

describe("proxy", () => {
  describe("isPublicPath", () => {
    test("returns true for public paths", () => {
      const ctx = createMockContext()
      expect(isPublicPath("/health", ctx)).toBe(true)
      expect(isPublicPath("/auth/google/start", ctx)).toBe(true)
    })

    test("returns false for non-public paths", () => {
      const ctx = createMockContext()
      expect(isPublicPath("/api/data", ctx)).toBe(false)
      expect(isPublicPath("/private", ctx)).toBe(false)
    })

    test("respects custom public paths", () => {
      const ctx = createMockContext({
        config: {
          ...createMockContext().config,
          publicPaths: new Set(["/custom", "/public"]),
        },
      })
      expect(isPublicPath("/custom", ctx)).toBe(true)
      expect(isPublicPath("/public", ctx)).toBe(true)
      expect(isPublicPath("/health", ctx)).toBe(false)
    })
  })

  describe("isSSERequest", () => {
    test("returns true for text/event-stream accept header", () => {
      expect(isSSERequest("/api", "text/event-stream")).toBe(true)
      expect(isSSERequest("/api", "application/json, text/event-stream")).toBe(true)
    })

    test("returns true for /event path", () => {
      expect(isSSERequest("/event", "text/html")).toBe(true)
    })

    test("returns true for /global/event path", () => {
      expect(isSSERequest("/global/event", "text/html")).toBe(true)
    })

    test("returns true for paths starting with /event", () => {
      expect(isSSERequest("/event/stream", "text/html")).toBe(true)
      expect(isSSERequest("/event/123", "text/html")).toBe(true)
    })

    test("returns false for non-SSE requests", () => {
      expect(isSSERequest("/api", "application/json")).toBe(false)
      expect(isSSERequest("/data", "text/html")).toBe(false)
    })
  })

  describe("checkAuthentication", () => {
    test("returns true for valid session cookie", () => {
      const ctx = createMockContext()
      const token = signSession(ctx)
      const req = {
        headers: {
          cookie: `${ctx.config.sessionCookieName}=${token}`,
        },
      }

      expect(checkAuthentication(req, ctx)).toBe(true)
    })

    test("returns false when cookie is missing", () => {
      const ctx = createMockContext()
      const req = {
        headers: {},
      }

      expect(checkAuthentication(req, ctx)).toBe(false)
    })

    test("returns false for invalid session cookie", () => {
      const ctx = createMockContext()
      const req = {
        headers: {
          cookie: `${ctx.config.sessionCookieName}=invalid.token`,
        },
      }

      expect(checkAuthentication(req, ctx)).toBe(false)
    })

    test("returns false for wrong cookie name", () => {
      const ctx = createMockContext()
      const token = signSession(ctx)
      const req = {
        headers: {
          cookie: `wrong_name=${token}`,
        },
      }

      expect(checkAuthentication(req, ctx)).toBe(false)
    })
  })

  describe("applyCors", () => {
    test("sets CORS headers with origin", () => {
      const headers: Record<string, string> = {}
      const mockRes = {
        setHeader: (name: string, value: string) => {
          headers[name] = value
        },
      }

      const req = {
        headers: {
          origin: "https://example.com",
        },
      }

      applyCors(req, mockRes)

      expect(headers["Access-Control-Allow-Origin"]).toBe("https://example.com")
      expect(headers["Vary"]).toBe("Origin")
    })

    test("sets wildcard origin when origin is missing", () => {
      const headers: Record<string, string> = {}
      const mockRes = {
        setHeader: (name: string, value: string) => {
          headers[name] = value
        },
      }

      const req = {
        headers: {},
      }

      applyCors(req, mockRes)

      expect(headers["Access-Control-Allow-Origin"]).toBe("*")
    })

    test("sets allow-credentials when origin is not wildcard", () => {
      const headers: Record<string, string> = {}
      const mockRes = {
        setHeader: (name: string, value: string) => {
          headers[name] = value
        },
      }

      const req = {
        headers: {
          origin: "https://example.com",
        },
      }

      applyCors(req, mockRes, { allowCredentials: true })

      expect(headers["Access-Control-Allow-Credentials"]).toBe("true")
    })

    test("does not set allow-credentials with wildcard origin", () => {
      const headers: Record<string, string> = {}
      const mockRes = {
        setHeader: (name: string, value: string) => {
          headers[name] = value
        },
      }

      const req = {
        headers: {},
      }

      applyCors(req, mockRes, { allowCredentials: true })

      expect(headers["Access-Control-Allow-Credentials"]).toBeUndefined()
    })

    test("sets expose-headers when provided", () => {
      const headers: Record<string, string> = {}
      const mockRes = {
        setHeader: (name: string, value: string) => {
          headers[name] = value
        },
      }

      const req = {
        headers: {
          origin: "https://example.com",
        },
      }

      applyCors(req, mockRes, { exposeHeaders: "X-Custom-Header" })

      expect(headers["Access-Control-Expose-Headers"]).toBe("X-Custom-Header")
    })

    test("handles array origin header", () => {
      const headers: Record<string, string> = {}
      const mockRes = {
        setHeader: (name: string, value: string) => {
          headers[name] = value
        },
      }

      const req = {
        headers: {
          origin: ["https://example.com"],
        },
      }

      applyCors(req, mockRes)

      expect(headers["Access-Control-Allow-Origin"]).toBe("*")
    })
  })
})
