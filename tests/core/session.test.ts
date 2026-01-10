import { describe, test, expect } from "bun:test"
import { signSession, verifySession } from "../../src/core/session.js"
import { createMockContext } from "../helpers/context.js"

describe("session", () => {
  test("signSession creates valid token", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)
    expect(token).toBeTruthy()
    expect(token.split(".")).toHaveLength(2)
  })

  test("verifySession validates correct token", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)
    const isValid = verifySession(token, ctx)
    expect(isValid).toBe(true)
  })

  test("verifySession rejects invalid token", () => {
    const ctx = createMockContext()
    expect(verifySession("invalid.token", ctx)).toBe(false)
    expect(verifySession("invalid", ctx)).toBe(false)
    expect(verifySession("", ctx)).toBe(false)
  })

  test("verifySession rejects token with wrong secret", () => {
    const ctx1 = createMockContext()
    const ctx2 = createMockContext({
      config: {
        ...ctx1.config,
        sessionSecret: "different-secret-at-least-32-characters-long",
      },
    })

    const token = signSession(ctx1)
    expect(verifySession(token, ctx1)).toBe(true)
    expect(verifySession(token, ctx2)).toBe(false)
  })
})
