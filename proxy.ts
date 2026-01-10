import http, { IncomingMessage, ServerResponse } from "http"
import dotenv from "dotenv"
import path from "path"
import { loadConfig } from "./src/config.js"
import { ConsoleLogger } from "./src/adapters/logger/console.js"
import { FileTokenStorage } from "./src/adapters/storage/file.js"
import { createProxyServer, handleUpgrade } from "./src/adapters/proxy/node.js"
import { createSSEStream } from "./src/adapters/proxy/sse-streaming.js"
import { isPublicPath, checkAuthentication, isSSERequest, applyCors } from "./src/core/proxy.js"
import { applySecurityHeaders, applySSEHeaders } from "./src/core/headers.js"
import { handleAuthStart, handleAuthCallback } from "./src/middleware/auth-flow.js"
import { logViewer, sseTest } from "./src/views/index.js"
import type { RequestContext } from "./src/types.js"

dotenv.config({ path: path.join(process.cwd(), ".env") })

const logger = new ConsoleLogger("opencode-gateway")
let config
try {
  config = loadConfig(process.env, undefined, logger)
} catch (error) {
  logger.error("Failed to load configuration", { error: error instanceof Error ? error.message : String(error) })
  process.exit(1)
}

const storage = new FileTokenStorage(config.tokenPath)

const ctx: RequestContext = {
  config,
  logger,
  storage,
  fetch: globalThis.fetch,
  now: () => Date.now(),
}

const proxy = createProxyServer(ctx)

const server = http.createServer(async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`)
  const pathname = url.pathname || "/"
  const accept = String(req.headers.accept || "")
  const isSSE = isSSERequest(pathname, accept)

  const rejectRequest = () => {
    if (isSSE) {
      logger.warn("Unauthorized", { method: req.method, path: pathname, kind: "sse" })
      res.writeHead(401, { "Content-Type": "application/json" })
      res.write(JSON.stringify({ error: "unauthorized" }))
    } else if (req.method && req.method.toUpperCase() === "GET") {
      logger.warn("Unauthorized", { method: req.method, path: pathname, kind: "redirect" })
      res.writeHead(302, { Location: "/auth/google/start" })
    } else {
      logger.warn("Unauthorized", { method: req.method, path: pathname, kind: "api" })
      res.writeHead(401, { "Content-Type": "application/json" })
      res.write(JSON.stringify({ error: "unauthorized" }))
    }
    res.end()
  }

  if (req.method === "OPTIONS") {
    const origin = req.headers.origin
    res.writeHead(200, {
      "Access-Control-Allow-Origin": origin || "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] || "Content-Type, Authorization",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Max-Age": "86400",
    })
    res.end()
    return
  }

  if (!isPublicPath(pathname, ctx)) {
    const isAuthenticated = checkAuthentication(req, ctx)
    if (!isAuthenticated) {
      rejectRequest()
      return
    }
  }

  if (pathname === "/health" || pathname === "/global/health") {
    proxy.web(req, res, { target: config.target })
    return
  }

  if (pathname === "/debug/sse-test") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
    res.end(sseTest())
    return
  }

  if (pathname === "/debug/sse") {
    if (!res.headersSent) {
      applyCors(req, res, { allowCredentials: true, exposeHeaders: "*" })
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
      applySSEHeaders(res)
      res.writeHead(200)
    }
    if (typeof (res as any).flushHeaders === "function") {
      ;(res as any).flushHeaders()
    }
    if (res.socket && typeof res.socket.setNoDelay === "function") {
      res.socket.setNoDelay(true)
    }
    if (res.socket && typeof res.socket.setTimeout === "function") {
      res.socket.setTimeout(0)
    }

    let counter = 0
    try {
      res.write("retry: 1000\n\n")
      res.write(":ok\n\n")
    } catch {}

    const interval = setInterval(() => {
      if (res.destroyed || res.writableEnded) return
      counter += 1
      const payload = JSON.stringify({ t: Date.now(), n: counter })
      try {
        res.write(`event: tick\ndata: ${payload}\n\n`)
      } catch {}
    }, 1000)

    const cleanup = () => {
      clearInterval(interval)
      try {
        res.end()
      } catch {}
    }
    req.once("close", cleanup)
    res.once("close", cleanup)
    return
  }

  if (pathname === "/auth/google/config") {
    res.writeHead(200, { "Content-Type": "application/json" })
    res.end(
      JSON.stringify({
        redirect_uri: config.googleRedirectUri,
        callback_path: config.callbackPath,
        client_id: config.googleClientId.substring(0, 20) + "...",
        client_secret_set: !!config.googleClientSecret,
        scopes: [
          "https://www.googleapis.com/auth/cloud-platform",
          "https://www.googleapis.com/auth/userinfo.email",
          "https://www.googleapis.com/auth/userinfo.profile",
        ],
      }),
    )
    return
  }

  if (pathname === "/auth/google/start") {
    try {
      const projectId = url.searchParams.get("project") || ""
      const result = await handleAuthStart(ctx, projectId)
      res.writeHead(302, { Location: result.url })
      res.end()
    } catch (err) {
      logger.error("Auth start error", { error: err instanceof Error ? err.message : String(err) })
      res.writeHead(500, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: (err as Error)?.message || "auth start failed" }))
    }
    return
  }

  if (pathname === config.callbackPath || pathname === "/auth/google/callback") {
    const code = url.searchParams.get("code")
    const state = url.searchParams.get("state") || ""
    if (!code) {
      res.writeHead(400, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: "missing code" }))
      return
    }
    try {
      const result = await handleAuthCallback(ctx, code, state, url.searchParams.get("redirect") || undefined)
      if (!result.success) {
        res.writeHead(500, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: result.error }))
        return
      }
      const headers: Record<string, string> = { Location: result.redirect || "/" }
      if (result.cookie) {
        headers["Set-Cookie"] = result.cookie
      }
      res.writeHead(302, headers)
      res.end()
    } catch (err) {
      logger.error("Auth callback error", { error: err instanceof Error ? err.message : String(err) })
      res.writeHead(500, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: (err as Error)?.message || "auth callback failed" }))
    }
    return
  }

  if (url.pathname === "/auth/google/token") {
    const token = storage.load()
    if (!token) {
      res.writeHead(404, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: "token not found" }))
      return
    }
    res.writeHead(200, { "Content-Type": "application/json" })
    res.end(JSON.stringify({ token }))
    return
  }

  if (pathname === "/logs") {
    const acceptHeader = (req.headers.accept || "").toLowerCase()
    const isStreamingRequest = acceptHeader.includes("text/event-stream")

    if (!isStreamingRequest) {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
      res.end(logViewer())
      return
    }

    createSSEStream(req, res, "/event", ctx)
    return
  }

  if (pathname === "/logs/stream") {
    createSSEStream(req, res, "/global/event", ctx)
    return
  }

  applySecurityHeaders(res, ctx)
  proxy.web(req, res, { target: config.target })
})

server.on("upgrade", (req, socket, head) => {
  handleUpgrade(req, socket, head, ctx, proxy)
})

server.listen(config.port, () => {
  logger.info(`Proxy server started`, {
    port: config.port,
    target: config.target,
  })
})
