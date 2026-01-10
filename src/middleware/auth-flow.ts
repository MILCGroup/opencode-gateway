import type { RequestContext, TokenPayload } from "../types.js"
import { authorizeGoogle, exchangeGoogle } from "../core/auth.js"
import { signSession } from "../core/session.js"
import { serializeCookie } from "../core/http-utils.js"

export async function handleAuthStart(ctx: RequestContext, projectId: string): Promise<{ url: string }> {
  const result = await authorizeGoogle(ctx, projectId)
  return { url: result.url }
}

export async function handleAuthCallback(
  ctx: RequestContext,
  code: string,
  state: string,
  redirectTo?: string,
): Promise<{ success: boolean; cookie?: string; redirect?: string; error?: string }> {
  const result = await exchangeGoogle(code, state, ctx)

  if (result.type !== "success") {
    return { success: false, error: result.error }
  }

  const payload = { ...result, storedAt: new Date().toISOString() }
  ctx.storage.save(payload)

  const cookie = serializeCookie({
    name: ctx.config.sessionCookieName,
    value: signSession(ctx),
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: ctx.config.cookieSecure,
  })

  const targetPath = redirectTo && redirectTo.startsWith("/") ? redirectTo : "/"

  return { success: true, cookie, redirect: targetPath }
}
