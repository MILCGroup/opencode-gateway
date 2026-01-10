export type TokenSuccess = {
  type: "success"
  refresh: string
  access: string
  expires: number
  email?: string
  projectId: string
}

export type TokenPayload = TokenSuccess | { type: "failed"; error: string }

export interface Logger {
  info(message: string, extra?: Record<string, unknown>): Promise<void> | void
  warn(message: string, extra?: Record<string, unknown>): Promise<void> | void
  error(message: string, extra?: Record<string, unknown>): Promise<void> | void
  debug(message: string, extra?: Record<string, unknown>): Promise<void> | void
}

export interface TokenStorage {
  load(): Promise<TokenSuccess | null> | TokenSuccess | null
  save(token: TokenSuccess): Promise<void> | void
  delete(): Promise<void> | void
}

export interface ProxyConfig {
  port: number
  targetHost: string
  targetPort: number
  target: string
  googleClientId: string
  googleClientSecret: string
  googleRedirectUri: string
  sessionSecret: string
  sessionCookieName: string
  cookieSecure: boolean
  tokenPath: string
  publicPaths: Set<string>
  callbackPath: string
  proxyToServerSecret?: string
  trustProxy?: boolean
}

export interface AuthProxyConfig {
  port?: number
  targetPort?: number
  targetHost?: string
  googleClientId?: string
  googleClientSecret?: string
  googleRedirectUri?: string
  sessionSecret?: string
  sessionCookieName?: string
  cookieSecure?: boolean
  tokenPath?: string
}

export interface RequestContext {
  config: ProxyConfig
  logger: Logger
  storage: TokenStorage
  fetch: typeof fetch
  now: () => number
}

export interface StatePayload {
  verifier: string
  projectId: string
  timestamp: number
}

export const STATE_TTL_MS = 10 * 60 * 1000
