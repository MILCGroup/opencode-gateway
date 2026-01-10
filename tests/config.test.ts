import { describe, test, expect } from "bun:test"
import { loadConfig } from "../src/config.js"

describe("config", () => {
  test("loadConfig loads from env vars", () => {
    const env = {
      PORT: "5000",
      TARGET_HOST: "localhost",
      TARGET_PORT: "5001",
      GOOGLE_REDIRECT_CLIENT_ID: "test-id",
      GOOGLE_REDIRECT_CLIENT_SECRET: "test-secret",
      SESSION_SECRET: "test-secret-at-least-32-characters-long",
    }

    const config = loadConfig(env)
    expect(config.port).toBe(5000)
    expect(config.targetHost).toBe("localhost")
    expect(config.targetPort).toBe(5001)
    expect(config.googleClientId).toBe("test-id")
    expect(config.googleClientSecret).toBe("test-secret")
  })

  test("loadConfig uses defaults when env vars missing", () => {
    const env = {
      GOOGLE_REDIRECT_CLIENT_ID: "test-id",
      GOOGLE_REDIRECT_CLIENT_SECRET: "test-secret",
      SESSION_SECRET: "test-secret-at-least-32-characters-long",
    }

    const config = loadConfig(env)
    expect(config.port).toBe(4096)
    expect(config.targetHost).toBe("127.0.0.1")
    expect(config.targetPort).toBe(4097)
  })

  test("loadConfig throws when SESSION_SECRET missing", () => {
    const env = {
      GOOGLE_REDIRECT_CLIENT_ID: "test-id",
      GOOGLE_REDIRECT_CLIENT_SECRET: "test-secret",
    }

    expect(() => loadConfig(env)).toThrow("SESSION_SECRET is required")
  })

  test("loadConfig throws when Google credentials missing", () => {
    const env = {
      SESSION_SECRET: "test-secret-at-least-32-characters-long",
    }

    expect(() => loadConfig(env)).toThrow("Google OAuth credentials are required")
  })

  test("loadConfig merges config object with env vars", () => {
    const env = {
      PORT: "5000",
      GOOGLE_REDIRECT_CLIENT_ID: "env-id",
      GOOGLE_REDIRECT_CLIENT_SECRET: "env-secret",
      SESSION_SECRET: "test-secret-at-least-32-characters-long",
    }

    const pluginConfig = {
      port: 6000,
      targetPort: 6001,
    }

    const config = loadConfig(env, pluginConfig)
    expect(config.port).toBe(6000)
    expect(config.targetPort).toBe(6001)
    expect(config.googleClientId).toBe("env-id")
  })
})
