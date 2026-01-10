import type { RequestContext } from "../types.js"

export function applySecurityHeaders(res: { setHeader: (name: string, value: string) => void }, ctx: RequestContext): void {
  res.setHeader("X-Content-Type-Options", "nosniff")
  res.setHeader("X-Frame-Options", "DENY")

  if (ctx.config.trustProxy || ctx.config.googleRedirectUri.startsWith("https:")) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
  }

  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com",
  ].join("; ")

  res.setHeader("Content-Security-Policy", csp)
}

export function applySSEHeaders(res: { setHeader: (name: string, value: string) => void; shouldKeepAlive?: boolean }): void {
  res.setHeader("Cache-Control", "no-cache, no-transform")
  res.setHeader("Connection", "keep-alive")
  res.setHeader("X-Accel-Buffering", "no")
  if (res.shouldKeepAlive !== undefined) {
    res.shouldKeepAlive = true
  }
}
