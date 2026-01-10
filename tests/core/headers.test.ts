import { describe, test, expect } from "bun:test"
import { applySecurityHeaders, applySSEHeaders } from "../../src/core/headers.js"
import { createMockContext } from "../helpers/context.js"

describe("headers", () => {
  test("applySecurityHeaders sets security headers", () => {
    const headers: Record<string, string> = {}
    const mockRes = {
      setHeader: (name: string, value: string) => {
        headers[name] = value
      },
    }

    const ctx = createMockContext()
    applySecurityHeaders(mockRes, ctx)

    expect(headers["X-Content-Type-Options"]).toBe("nosniff")
    expect(headers["X-Frame-Options"]).toBe("DENY")
    expect(headers["Content-Security-Policy"]).toContain("default-src 'self'")
  })

  test("applySecurityHeaders sets HSTS when trustProxy is true", () => {
    const headers: Record<string, string> = {}
    const mockRes = {
      setHeader: (name: string, value: string) => {
        headers[name] = value
      },
    }

    const ctx = createMockContext({
      config: {
        ...createMockContext().config,
        trustProxy: true,
      },
    })
    applySecurityHeaders(mockRes, ctx)

    expect(headers["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains")
  })

  test("applySecurityHeaders sets HSTS when redirect URI is https", () => {
    const headers: Record<string, string> = {}
    const mockRes = {
      setHeader: (name: string, value: string) => {
        headers[name] = value
      },
    }

    const ctx = createMockContext({
      config: {
        ...createMockContext().config,
        googleRedirectUri: "https://example.com/callback",
      },
    })
    applySecurityHeaders(mockRes, ctx)

    expect(headers["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains")
  })

  test("applySecurityHeaders does not set HSTS when conditions not met", () => {
    const headers: Record<string, string> = {}
    const mockRes = {
      setHeader: (name: string, value: string) => {
        headers[name] = value
      },
    }

    const ctx = createMockContext({
      config: {
        ...createMockContext().config,
        trustProxy: false,
        googleRedirectUri: "http://localhost:4096/callback",
      },
    })
    applySecurityHeaders(mockRes, ctx)

    expect(headers["Strict-Transport-Security"]).toBeUndefined()
  })

  test("applySSEHeaders sets SSE-specific headers", () => {
    const headers: Record<string, string> = {}
    const mockRes = {
      setHeader: (name: string, value: string) => {
        headers[name] = value
      },
      shouldKeepAlive: false,
    }

    applySSEHeaders(mockRes)

    expect(headers["Cache-Control"]).toBe("no-cache, no-transform")
    expect(headers["Connection"]).toBe("keep-alive")
    expect(headers["X-Accel-Buffering"]).toBe("no")
    expect(mockRes.shouldKeepAlive).toBe(true)
  })

  test("applySSEHeaders sets shouldKeepAlive when property exists", () => {
    const headers: Record<string, string> = {}
    const mockRes = {
      setHeader: (name: string, value: string) => {
        headers[name] = value
      },
      shouldKeepAlive: false,
    }

    applySSEHeaders(mockRes)

    expect(mockRes.shouldKeepAlive).toBe(true)
  })
})
