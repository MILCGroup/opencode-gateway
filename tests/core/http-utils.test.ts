import { describe, test, expect } from "bun:test"
import { parseCookies, serializeCookie, stripHopByHopHeaders } from "../../src/core/http-utils.js"

describe("http-utils", () => {
  test("parseCookies parses cookie string", () => {
    const cookies = parseCookies("session=abc123; theme=dark")
    expect(cookies.session).toBe("abc123")
    expect(cookies.theme).toBe("dark")
  })

  test("parseCookies handles empty string", () => {
    const cookies = parseCookies("")
    expect(Object.keys(cookies)).toHaveLength(0)
  })

  test("parseCookies handles undefined", () => {
    const cookies = parseCookies(undefined)
    expect(Object.keys(cookies)).toHaveLength(0)
  })

  test("serializeCookie creates valid cookie string", () => {
    const cookie = serializeCookie({
      name: "session",
      value: "abc123",
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    })

    expect(cookie).toContain("session=abc123")
    expect(cookie).toContain("Path=/")
    expect(cookie).toContain("HttpOnly")
    expect(cookie).toContain("Secure")
    expect(cookie).toContain("SameSite=Lax")
  })

  test("stripHopByHopHeaders removes hop-by-hop headers", () => {
    const headers = {
      "connection": "keep-alive",
      "content-type": "application/json",
      "transfer-encoding": "chunked",
      "authorization": "Bearer token",
    }

    const cleaned = stripHopByHopHeaders(headers)
    expect(cleaned.connection).toBeUndefined()
    expect(cleaned["transfer-encoding"]).toBeUndefined()
    expect(cleaned["content-type"]).toBe("application/json")
    expect(cleaned.authorization).toBe("Bearer token")
  })
})
