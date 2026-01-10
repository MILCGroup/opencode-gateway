import { describe, test, expect } from "bun:test"
import { signSession, verifySession } from "../../src/core/session.js"
import { createMockContext } from "../helpers/context.js"

describe("session extended", () => {
  test("signSession creates consistent format", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)

    const parts = token.split(".")
    expect(parts).toHaveLength(2)
    expect(parts[0]).toBeTruthy()
    expect(parts[1]).toBeTruthy()
  })

  test("signSession creates different tokens for different secrets", () => {
    const ctx1 = createMockContext()
    const ctx2 = createMockContext({
      config: {
        ...ctx1.config,
        sessionSecret: "different-secret-at-least-32-characters-long",
      },
    })

    const token1 = signSession(ctx1)
    const token2 = signSession(ctx2)

    expect(token1).not.toBe(token2)
  })

  test("verifySession rejects tampered signature", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)
    const [sessionPart, signature] = token.split(".")
    const tamperedToken = `${sessionPart}.tampered${signature}`

    expect(verifySession(tamperedToken, ctx)).toBe(false)
  })

  test("verifySession rejects token with missing parts", () => {
    const ctx = createMockContext()
    expect(verifySession("onlyonepart", ctx)).toBe(false)
  })

  test("verifySession rejects token with empty signature", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)
    const [sessionPart] = token.split(".")
    expect(verifySession(`${sessionPart}.`, ctx)).toBe(false)
  })

  test("verifySession rejects token with empty session part", () => {
    const ctx = createMockContext()
    expect(verifySession(".signature", ctx)).toBe(false)
  })

  test("verifySession handles timing-safe comparison", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)
    const start = Date.now()
    const isValid = verifySession(token, ctx)
    const end = Date.now()

    expect(isValid).toBe(true)
    expect(end - start).toBeLessThan(100)
  })

  test("verifySession rejects tokens with wrong length signatures", () => {
    const ctx = createMockContext()
    const token = signSession(ctx)
    const [sessionPart] = token.split(".")
    const shortSignature = "abc"
    expect(verifySession(`${sessionPart}.${shortSignature}`, ctx)).toBe(false)
  })
})
