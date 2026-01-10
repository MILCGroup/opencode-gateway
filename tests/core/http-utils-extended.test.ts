import { describe, test, expect } from "bun:test"
import { parseCookies, serializeCookie } from "../../src/core/http-utils.js"

describe("http-utils extended", () => {
  describe("parseCookies", () => {
    test("handles URL-encoded cookie values", () => {
      const cookies = parseCookies("session=abc%20123; theme=dark%20mode")
      expect(cookies.session).toBe("abc%20123")
      expect(cookies.theme).toBe("dark%20mode")
    })

    test("handles cookies with equals sign in value", () => {
      const cookies = parseCookies("data=key=value; other=test")
      expect(cookies.data).toBe("key=value")
      expect(cookies.other).toBe("test")
    })

    test("handles cookies with multiple equals signs", () => {
      const cookies = parseCookies("complex=a=b=c; simple=test")
      expect(cookies.complex).toBe("a=b=c")
      expect(cookies.simple).toBe("test")
    })

    test("handles whitespace around cookies", () => {
      const cookies = parseCookies("  session=abc  ;  theme=dark  ")
      expect(cookies.session).toBe("abc")
      expect(cookies.theme).toBe("dark")
    })

    test("handles malformed cookie with no equals sign", () => {
      const cookies = parseCookies("invalidcookie; valid=test")
      expect(cookies.valid).toBe("test")
      expect(cookies.invalidcookie).toBe("")
    })

    test("handles empty cookie value", () => {
      const cookies = parseCookies("empty=; filled=value")
      expect(cookies.empty).toBe("")
      expect(cookies.filled).toBe("value")
    })

    test("handles cookie with only key", () => {
      const cookies = parseCookies("keyonly; other=value")
      expect(cookies.keyonly).toBe("")
      expect(cookies.other).toBe("value")
    })
  })

  describe("serializeCookie", () => {
    test("creates cookie with domain", () => {
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
        domain: "example.com",
      })

      expect(cookie).toContain("session=abc123")
      expect(cookie).toContain("Domain=example.com")
    })

    test("creates cookie with maxAge", () => {
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
        maxAge: 3600,
      })

      expect(cookie).toContain("Max-Age=3600")
    })

    test("creates cookie with expires", () => {
      const date = new Date("2024-01-01T00:00:00Z")
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
        expires: date,
      })

      expect(cookie).toContain("Expires=")
      expect(cookie).toContain("Mon, 01 Jan 2024 00:00:00 GMT")
    })

    test("creates cookie with SameSite=None", () => {
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
        sameSite: "None",
      })

      expect(cookie).toContain("SameSite=None")
    })

    test("creates cookie with SameSite=Strict", () => {
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
        sameSite: "Strict",
      })

      expect(cookie).toContain("SameSite=Strict")
    })

    test("creates minimal cookie with only name and value", () => {
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
      })

      expect(cookie).toBe("session=abc123")
    })

    test("creates cookie with all options", () => {
      const date = new Date("2024-01-01T00:00:00Z")
      const cookie = serializeCookie({
        name: "session",
        value: "abc123",
        path: "/",
        domain: "example.com",
        maxAge: 3600,
        expires: date,
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
      })

      expect(cookie).toContain("session=abc123")
      expect(cookie).toContain("Path=/")
      expect(cookie).toContain("Domain=example.com")
      expect(cookie).toContain("Max-Age=3600")
      expect(cookie).toContain("Expires=")
      expect(cookie).toContain("HttpOnly")
      expect(cookie).toContain("Secure")
      expect(cookie).toContain("SameSite=Lax")
    })
  })
})
