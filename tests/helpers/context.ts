import type { RequestContext, ProxyConfig, Logger, TokenStorage } from "../../src/types.js"

export function createMockContext(overrides?: Partial<RequestContext>): RequestContext {
  const mockLogger: Logger = {
    info: () => {},
    warn: () => {},
    error: () => {},
    debug: () => {},
  }

  const mockStorage: TokenStorage = {
    load: () => null,
    save: () => {},
    delete: () => {},
  }

  const mockConfig: ProxyConfig = {
    port: 4096,
    targetHost: "127.0.0.1",
    targetPort: 4097,
    target: "http://127.0.0.1:4097",
    googleClientId: "test-client-id",
    googleClientSecret: "test-client-secret",
    googleRedirectUri: "http://localhost:4096/auth/google/callback",
    sessionSecret: "test-session-secret-at-least-32-characters-long",
    sessionCookieName: "opencode_session",
    cookieSecure: false,
    tokenPath: "/tmp/test-token.json",
    publicPaths: new Set(["/health", "/auth/google/start"]),
    callbackPath: "/auth/google/callback",
  }

  return {
    config: overrides?.config || mockConfig,
    logger: overrides?.logger || mockLogger,
    storage: overrides?.storage || mockStorage,
    fetch: overrides?.fetch || globalThis.fetch,
    now: overrides?.now || (() => Date.now()),
  }
}
