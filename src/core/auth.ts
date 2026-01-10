import crypto from "crypto"
import type { RequestContext, TokenPayload, StatePayload } from "../types.js"
import { STATE_TTL_MS } from "../types.js"

function base64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

export function generatePkce(): { verifier: string; challenge: string } {
  const verifier = base64url(crypto.randomBytes(32))
  const challenge = base64url(crypto.createHash("sha256").update(verifier).digest())
  return { verifier, challenge }
}

export function encodeState(payload: { verifier: string; projectId: string }): string {
  const statePayload: StatePayload = {
    ...payload,
    timestamp: Date.now(),
  }
  return Buffer.from(JSON.stringify(statePayload), "utf8").toString("base64url")
}

export function decodeState(state: string): StatePayload | null {
  try {
    const normalized = state.replace(/-/g, "+").replace(/_/g, "/")
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=")
    const json = Buffer.from(padded, "base64").toString("utf8")
    const parsed = JSON.parse(json) as StatePayload

    if (!parsed.verifier || !parsed.timestamp) {
      return null
    }

    const age = Date.now() - parsed.timestamp
    if (age > STATE_TTL_MS) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/cloud-platform",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
]

export async function authorizeGoogle(ctx: RequestContext, projectId = ""): Promise<{ url: string; verifier: string; projectId: string }> {
  const pkce = generatePkce()
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  url.searchParams.set("client_id", ctx.config.googleClientId)
  url.searchParams.set("response_type", "code")
  url.searchParams.set("redirect_uri", ctx.config.googleRedirectUri)
  url.searchParams.set("scope", GOOGLE_SCOPES.join(" "))
  url.searchParams.set("code_challenge", pkce.challenge)
  url.searchParams.set("code_challenge_method", "S256")
  url.searchParams.set("state", encodeState({ verifier: pkce.verifier, projectId: projectId || "" }))
  url.searchParams.set("access_type", "offline")
  url.searchParams.set("prompt", "consent")
  return { url: url.toString(), verifier: pkce.verifier, projectId: projectId || "" }
}

export async function exchangeGoogle(code: string, state: string, ctx: RequestContext): Promise<TokenPayload> {
  const statePayload = decodeState(state)
  if (!statePayload) {
    await ctx.logger.error("Invalid or expired state parameter", { state: state.substring(0, 20) })
    return { type: "failed", error: "Invalid or expired state parameter" }
  }

  const { verifier } = statePayload
  const startTime = ctx.now()

  const requestBody = new URLSearchParams({
    client_id: ctx.config.googleClientId,
    client_secret: ctx.config.googleClientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: ctx.config.googleRedirectUri,
    code_verifier: verifier,
  })

  await ctx.logger.info("OAuth token exchange request", {
    redirect_uri: ctx.config.googleRedirectUri,
    client_id: ctx.config.googleClientId,
    client_secret_length: ctx.config.googleClientSecret?.length || 0,
    code_length: code?.length || 0,
    has_verifier: !!verifier,
  })

  try {
    const tokenResponse = await ctx.fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: requestBody,
    })

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text()
      let parsedError: any = {}
      try {
        parsedError = JSON.parse(errorText)
      } catch {
        parsedError = { raw: errorText }
      }

      await ctx.logger.error("OAuth token exchange failed", {
        status: tokenResponse.status,
        statusText: tokenResponse.statusText,
        error: parsedError,
        redirect_uri: ctx.config.googleRedirectUri,
        redirect_uri_length: ctx.config.googleRedirectUri.length,
        client_id: ctx.config.googleClientId,
        client_id_length: ctx.config.googleClientId.length,
        client_secret_set: !!ctx.config.googleClientSecret,
        client_secret_length: ctx.config.googleClientSecret?.length || 0,
      })

      const errorMessage = parsedError.error_description || parsedError.error || errorText
      return { type: "failed", error: errorMessage }
    }

    const tokenPayload = (await tokenResponse.json()) as {
      access_token: string
      expires_in: number
      refresh_token?: string
    }

    const userInfoResponse = await ctx.fetch("https://www.googleapis.com/oauth2/v1/userinfo?alt=json", {
      headers: { Authorization: `Bearer ${tokenPayload.access_token}` },
    })

    const userInfo = userInfoResponse.ok ? ((await userInfoResponse.json()) as { email?: string }) : {}

    const refreshToken = tokenPayload.refresh_token
    if (!refreshToken) {
      return { type: "failed", error: "Missing refresh token in response" }
    }

    return {
      type: "success",
      refresh: refreshToken,
      access: tokenPayload.access_token,
      expires: startTime + (tokenPayload.expires_in || 0) * 1000,
      email: userInfo.email,
      projectId: statePayload.projectId || "",
    }
  } catch (error) {
    await ctx.logger.error("OAuth exchange error", {
      error: error instanceof Error ? error.message : String(error),
    })
    return { type: "failed", error: error instanceof Error ? error.message : "Unknown error" }
  }
}
