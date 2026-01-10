import http, { IncomingMessage, ServerResponse } from "http"
import httpProxy from "http-proxy"
import type { RequestContext } from "../../types.js"
import { isSSERequest, checkAuthentication, applyCors } from "../../core/proxy.js"
import { applySecurityHeaders, applySSEHeaders } from "../../core/headers.js"
import { stripHopByHopHeaders } from "../../core/http-utils.js"

export interface ProxyServer {
  web: (req: IncomingMessage, res: ServerResponse, options?: { target?: string }) => void
  ws: (req: IncomingMessage, socket: any, head: Buffer, options?: { target?: string }) => void
}

export function createProxyServer(ctx: RequestContext): ProxyServer {
  const proxy = httpProxy.createProxyServer({
    target: ctx.config.target,
    changeOrigin: true,
    ws: true,
    xfwd: true,
    followRedirects: true,
    selfHandleResponse: false,
  })

  proxy.on("proxyReq", (proxyReq: any, req: IncomingMessage, res: ServerResponse) => {
    const accept = String(req.headers.accept || "")
    const pathname = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`).pathname
    const isSSE = isSSERequest(pathname, accept)

    if (ctx.config.proxyToServerSecret) {
      proxyReq.setHeader("X-Proxy-Secret", ctx.config.proxyToServerSecret)
    }

    if (isSSE) {
      proxyReq.setHeader("Accept", "text/event-stream")
      proxyReq.setHeader("Cache-Control", "no-cache")
      proxyReq.setHeader("Accept-Encoding", "identity")

      if (!res.headersSent) {
        applySSEHeaders(res)
        if (res.flushHeaders) {
          res.flushHeaders()
        }
      }

      if (res.socket && typeof res.socket.setNoDelay === "function") {
        res.socket.setNoDelay(true)
      }
      if (res.socket && typeof res.socket.setTimeout === "function") {
        res.socket.setTimeout(0)
      }
    }
  })

  proxy.on("proxyRes", (proxyRes: IncomingMessage, req: IncomingMessage, res: ServerResponse) => {
    const pathname = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`).pathname
    const contentType = (proxyRes.headers["content-type"] || proxyRes.headers["Content-Type"] || "").toLowerCase()
    const isStreaming = contentType.includes("text/event-stream") || isSSERequest(pathname, String(req.headers.accept || ""))

    if (isStreaming) {
      if (!res.headersSent) {
        applySSEHeaders(res)
        if (res.flushHeaders) {
          res.flushHeaders()
        }
      }

      if (res.socket && typeof res.socket.setNoDelay === "function") {
        res.socket.setNoDelay(true)
      }
      if (res.socket && typeof res.socket.setTimeout === "function") {
        res.socket.setTimeout(0)
      }
    }

    const corsHeaders = [
      "access-control-allow-origin",
      "access-control-allow-methods",
      "access-control-allow-headers",
      "access-control-allow-credentials",
      "access-control-expose-headers",
      "access-control-max-age",
    ]

    if (!res.headersSent) {
      corsHeaders.forEach((header) => {
        const value = proxyRes.headers[header]
        if (value) {
          res.setHeader(header, value as string)
        }
      })
    }
  })

  proxy.on("error", async (err: any, req: IncomingMessage, res: any) => {
    const url = req.url || "/"
    const method = req.method || "UNKNOWN"
    await ctx.logger.error("Proxy error", {
      message: err?.message,
      code: err?.code,
      errno: err?.errno,
      syscall: err?.syscall,
      target: ctx.config.target,
      url,
      method,
      stack: err?.stack,
    })

    const response = res as ServerResponse | undefined
    if (response && !response.headersSent) {
      response.writeHead(502, { "Content-Type": "application/json" })
      response.end(
        JSON.stringify({
          error: "Proxy error",
          message: err?.message,
          code: err?.code,
          target: ctx.config.target,
        }),
      )
    }
  })

  return proxy
}

export function handleUpgrade(req: IncomingMessage, socket: any, head: Buffer, ctx: RequestContext, proxy: ProxyServer): void {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`)
  const pathname = url.pathname || "/"

  const isPublic = ctx.config.publicPaths.has(pathname)
  if (!isPublic) {
    const isAuthenticated = checkAuthentication(req, ctx)
    if (!isAuthenticated) {
      ctx.logger.warn("Unauthorized WebSocket upgrade", { method: "UPGRADE", path: pathname })
      socket.destroy()
      return
    }
  }

  proxy.ws(req, socket, head, { target: ctx.config.target })
}
