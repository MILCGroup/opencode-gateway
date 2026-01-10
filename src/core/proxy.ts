import type { RequestContext } from "../types.js"
import { verifySession } from "./session.js"
import { parseCookies } from "./http-utils.js"

export function isPublicPath(pathname: string, ctx: RequestContext): boolean {
  return ctx.config.publicPaths.has(pathname)
}

export function isSSERequest(pathname: string, acceptHeader: string): boolean {
  return acceptHeader.includes("text/event-stream") || pathname === "/event" || pathname === "/global/event" || pathname.startsWith("/event")
}

export function checkAuthentication(req: { headers: { cookie?: string } }, ctx: RequestContext): boolean {
  const cookies = parseCookies(req.headers.cookie)
  const sessionCookie = cookies[ctx.config.sessionCookieName]
  if (!sessionCookie) return false
  return verifySession(sessionCookie, ctx)
}

export function applyCors(req: { headers: { origin?: string | string[] } }, res: { setHeader: (name: string, value: string) => void }, options?: { exposeHeaders?: string; allowCredentials?: boolean }): void {
  const origin = typeof req.headers.origin === "string" && req.headers.origin ? req.headers.origin : "*"
  res.setHeader("Access-Control-Allow-Origin", origin)
  res.setHeader("Vary", "Origin")

  if (options?.allowCredentials) {
    if (origin !== "*") {
      res.setHeader("Access-Control-Allow-Credentials", "true")
    }
  }

  if (options?.exposeHeaders) {
    res.setHeader("Access-Control-Expose-Headers", options.exposeHeaders)
  }
}
