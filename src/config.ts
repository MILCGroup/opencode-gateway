import path from "path"
import os from "os"
import type { ProxyConfig, AuthProxyConfig } from "./types.js"

function expandPath(filePath: string): string {
  if (filePath.startsWith("~/")) {
    return path.join(os.homedir(), filePath.slice(2))
  }
  return filePath
}

function normalizeRedirectUri(uri: string | undefined, defaultPort: number): string {
  const defaultUri = `http://localhost:${defaultPort}/auth/google/callback`
  const rawUri = uri?.trim() || defaultUri
  try {
    const url = new URL(rawUri)
    if (url.pathname.endsWith("/") && url.pathname !== "/") {
      url.pathname = url.pathname.replace(/\/+$/, "")
      return url.toString()
    }
    return rawUri
  } catch {
    return rawUri
  }
}

function getCallbackPath(redirectUri: string): string {
  try {
    const url = new URL(redirectUri)
    return url.pathname || "/auth/google/callback"
  } catch {
    return "/auth/google/callback"
  }
}

function validateSecret(secret: string | undefined, name: string, logger?: { warn: (msg: string, extra?: Record<string, unknown>) => void }): void {
  if (!secret) {
    throw new Error(`${name} is required`)
  }

  if (secret.length < 32) {
    logger?.warn(`${name} is too short (${secret.length} chars), recommend at least 32 characters`, {
      secret_length: secret.length,
    })
  }

  if (secret === "change-me" || secret === "secret" || secret.length < 16) {
    logger?.warn(`${name} appears to be using a default or weak value`, {
      secret_length: secret.length,
    })
  }
}

export function loadConfig(
  env: Record<string, string | undefined>,
  config?: AuthProxyConfig,
  logger?: { warn: (msg: string, extra?: Record<string, unknown>) => void },
): ProxyConfig {
  const PORT = config?.port ?? Number(env.PORT ?? 4096)
  const TARGET_HOST = config?.targetHost ?? (env.TARGET_HOST ?? "127.0.0.1")
  const TARGET_PORT = config?.targetPort ?? Number(env.TARGET_PORT ?? 4097)
  const GOOGLE_CLIENT_ID = env.GOOGLE_REDIRECT_CLIENT_ID?.trim() ?? config?.googleClientId?.trim() ?? ""
  const GOOGLE_CLIENT_SECRET = env.GOOGLE_REDIRECT_CLIENT_SECRET?.trim() ?? config?.googleClientSecret?.trim() ?? ""
  const GOOGLE_REDIRECT_URI = normalizeRedirectUri(config?.googleRedirectUri ?? env.GOOGLE_REDIRECT_URI, PORT)
  const SESSION_SECRET = env.SESSION_SECRET?.trim() ?? config?.sessionSecret?.trim() ?? ""
  const SESSION_COOKIE_NAME = config?.sessionCookieName ?? env.SESSION_COOKIE_NAME ?? "opencode_session"
  const TOKEN_PATH = config?.tokenPath || env.TOKEN_PATH || path.join(os.homedir(), ".opencode-gateway", "google-auth.json")

  const COOKIE_SECURE = (() => {
    if (config?.cookieSecure !== undefined) return config.cookieSecure
    if (env.COOKIE_SECURE !== undefined) return env.COOKIE_SECURE !== "false"
    try {
      const redirectUrl = new URL(GOOGLE_REDIRECT_URI)
      return redirectUrl.protocol === "https:"
    } catch {
      return false
    }
  })()

  validateSecret(SESSION_SECRET, "SESSION_SECRET", logger)

  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    throw new Error("Google OAuth credentials are required (GOOGLE_REDIRECT_CLIENT_ID and GOOGLE_REDIRECT_CLIENT_SECRET)")
  }

  const target = `http://${TARGET_HOST}:${TARGET_PORT}`
  const CALLBACK_PATH = getCallbackPath(GOOGLE_REDIRECT_URI)

  const PUBLIC_PATHS = new Set([
    "/health",
    "/global/health",
    "/auth/google/start",
    "/auth/google/config",
    CALLBACK_PATH,
    "/auth/google/callback",
    "/debug/sse",
    "/debug/sse-test",
  ])

  return {
    port: PORT,
    targetHost: TARGET_HOST,
    targetPort: TARGET_PORT,
    target,
    googleClientId: GOOGLE_CLIENT_ID,
    googleClientSecret: GOOGLE_CLIENT_SECRET,
    googleRedirectUri: GOOGLE_REDIRECT_URI,
    sessionSecret: SESSION_SECRET,
    sessionCookieName: SESSION_COOKIE_NAME,
    cookieSecure: COOKIE_SECURE,
    tokenPath: expandPath(TOKEN_PATH),
    publicPaths: PUBLIC_PATHS,
    callbackPath: CALLBACK_PATH,
    proxyToServerSecret: env.PROXY_TO_SERVER_SECRET,
    trustProxy: env.TRUST_PROXY === "true",
  }
}
