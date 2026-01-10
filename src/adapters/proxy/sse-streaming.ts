import http, { IncomingMessage } from "http"
import type { RequestContext } from "../../types.js"
import { applySSEHeaders } from "../../core/headers.js"
import { applyCors } from "../../core/proxy.js"
import { stripHopByHopHeaders } from "../../core/http-utils.js"

export function createSSEStream(
  req: IncomingMessage,
  res: { writeHead: (status: number, headers?: Record<string, string>) => void; setHeader: (name: string, value: string) => void; write: (chunk: string) => boolean; end: () => void; destroyed: boolean; writableEnded: boolean; shouldKeepAlive?: boolean; socket?: any; flushHeaders?: () => void },
  upstreamPath: string,
  ctx: RequestContext,
): void {
  const startTime = ctx.now()

  if (!res.headersSent) {
    applyCors(req, res, { allowCredentials: true, exposeHeaders: "*" })
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
    applySSEHeaders(res)
    res.writeHead(200)
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders()
    }
  }

  res.shouldKeepAlive = true

  if (res.socket && typeof res.socket.setNoDelay === "function") {
    res.socket.setNoDelay(true)
  }
  if (res.socket && typeof res.socket.setTimeout === "function") {
    res.socket.setTimeout(0)
  }

  const connectToUpstream = () => {
    const upstreamHeaders: Record<string, string | string[] | undefined> = {}

    Object.keys(req.headers).forEach((key) => {
      const lowerKey = key.toLowerCase()
      if (lowerKey === "host" || lowerKey === "content-length" || lowerKey === "accept-encoding") {
        return
      }
      upstreamHeaders[key] = req.headers[key]
    })

    upstreamHeaders["host"] = `${ctx.config.targetHost}:${ctx.config.targetPort}`
    upstreamHeaders["accept"] = "text/event-stream"
    upstreamHeaders["cache-control"] = "no-cache"
    upstreamHeaders["connection"] = "keep-alive"
    upstreamHeaders["accept-encoding"] = "identity"

    if (ctx.config.proxyToServerSecret) {
      upstreamHeaders["X-Proxy-Secret"] = ctx.config.proxyToServerSecret
    }

    if (req.headers["last-event-id"]) {
      upstreamHeaders["last-event-id"] = req.headers["last-event-id"]
    }

    const proxyReq = http.request(
      {
        hostname: ctx.config.targetHost,
        port: ctx.config.targetPort,
        path: upstreamPath,
        method: req.method,
        headers: upstreamHeaders,
        timeout: 0,
      },
      (proxyRes: IncomingMessage) => {
        const status = proxyRes.statusCode || 0
        const upstreamType = String(proxyRes.headers["content-type"] || proxyRes.headers["Content-Type"] || "").toLowerCase()

        if (!res.headersSent) {
          applyCors(req, res, { allowCredentials: true, exposeHeaders: "*" })

          const responseHeaders: Record<string, string> = {
            "Content-Type": upstreamType || "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
          }

          Object.entries(proxyRes.headers).forEach(([key, value]) => {
            const lowerKey = key.toLowerCase()
            if (lowerKey.startsWith("access-control-")) {
              if (typeof value === "string") {
                responseHeaders[key] = value
              } else if (Array.isArray(value) && value.length > 0) {
                responseHeaders[key] = value[0]
              }
            }
          })

          res.writeHead(status || 200, responseHeaders)

          if (typeof res.flushHeaders === "function") {
            res.flushHeaders()
          }
        }

        res.shouldKeepAlive = true

        if (res.socket && typeof res.socket.setNoDelay === "function") {
          res.socket.setNoDelay(true)
        }
        if (res.socket && typeof res.socket.setTimeout === "function") {
          res.socket.setTimeout(0)
        }

        if (status && status !== 200) {
          ctx.logger.error("SSE upstream non-200 status", { status, contentType: upstreamType })

          if (!res.headersSent) {
            applyCors(req, res, { allowCredentials: true, exposeHeaders: "*" })
            res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
            res.setHeader("Cache-Control", "no-cache, no-transform")
            res.setHeader("Connection", "keep-alive")
            res.writeHead(200)
          }

          let errorBody = ""
          proxyRes.on("data", (chunk: Buffer) => {
            errorBody += chunk.toString()
          })

          proxyRes.on("end", () => {
            try {
              res.write(
                `event: error\ndata: ${JSON.stringify({
                  error: "upstream_error",
                  status,
                  message: status === 404 ? "Log endpoint not found on OpenCode server" : `Upstream returned ${status}`,
                  body: errorBody.substring(0, 500),
                })}\n\n`,
              )
            } catch {}
            res.end()
          })

          proxyRes.resume()
          return
        }

        let chunkCount = 0
        let totalBytes = 0

        proxyRes.on("data", (chunk: Buffer) => {
          if (res.destroyed || res.writableEnded) {
            proxyRes.destroy()
            return
          }

          chunkCount++
          totalBytes += chunk.length

          if (chunkCount <= 5 || chunkCount % 100 === 0) {
            const preview = chunk.toString().substring(0, 200).replace(/\n/g, "\\n")
            ctx.logger.debug("SSE data chunk", {
              chunk: chunkCount,
              bytes: chunk.length,
              totalBytes,
              preview,
            })
          }

          try {
            const flushed = res.write(chunk)
            if (!flushed) {
              proxyRes.pause()
              res.once("drain", () => {
                if (!proxyRes.destroyed) {
                  proxyRes.resume()
                }
              })
            }
          } catch (err) {
            ctx.logger.error("Error writing SSE chunk", { error: err instanceof Error ? err.message : String(err) })
            proxyRes.destroy()
            if (!res.destroyed && !res.writableEnded) {
              res.end()
            }
          }
        })

        proxyRes.on("end", () => {
          ctx.logger.debug("SSE upstream stream ended, reconnecting...", {
            chunkCount,
            totalBytes,
            duration: ctx.now() - startTime,
          })
          if (!res.destroyed && !res.writableEnded) {
            try {
              res.write(`: upstream connection closed, reconnecting\n\n`)
              setTimeout(() => {
                if (!res.destroyed && !res.writableEnded) {
                  connectToUpstream()
                }
              }, 1000)
            } catch {}
          }
        })

        proxyRes.on("error", (err: Error) => {
          ctx.logger.error("SSE upstream error, will retry", {
            message: err.message,
            name: err.name,
          })
          if (!res.destroyed && !res.writableEnded) {
            try {
              res.write(`: upstream error, reconnecting\n\n`)
              setTimeout(() => {
                if (!res.destroyed && !res.writableEnded) {
                  connectToUpstream()
                }
              }, 1000)
            } catch {}
          }
        })

        const cleanup = () => {
          try {
            proxyRes.destroy()
          } catch {}
        }
        req.once("close", cleanup)
        res.once("close", cleanup)
      },
    )

    const cleanupReq = () => {
      try {
        proxyReq.destroy()
      } catch {}
    }
    req.once("close", cleanupReq)
    res.once("close", cleanupReq)

    proxyReq.setTimeout(0)
    proxyReq.setNoDelay(true)

    proxyReq.on("error", (err: Error) => {
      ctx.logger.error("SSE proxy error", {
        message: err.message,
        name: err.name,
        code: (err as any).code,
      })

      if (!res.destroyed && !res.writableEnded) {
        if (!res.headersSent) {
          applyCors(req, res, { allowCredentials: true, exposeHeaders: "*" })
          res.setHeader("Content-Type", "text/event-stream; charset=utf-8")
          res.setHeader("Cache-Control", "no-cache, no-transform")
          res.setHeader("Connection", "keep-alive")
          res.writeHead(200)
        }

        const errorMessage =
          (err as any).code === "ECONNREFUSED"
            ? "Cannot connect to OpenCode server. Is it running?"
            : (err as any).code === "ENOTFOUND"
              ? "OpenCode server host not found"
              : err.message

        if ((err as any).code === "ECONNREFUSED" || (err as any).code === "ENOTFOUND") {
          try {
            res.write(
              `event: error\ndata: ${JSON.stringify({
                error: "connection_error",
                message: errorMessage,
                code: (err as any).code,
              })}\n\n`,
            )
            res.write(`retry: 1000\n\n`)
            setTimeout(() => {
              if (!res.destroyed && !res.writableEnded) {
                connectToUpstream()
              }
            }, 1000)
          } catch {}
        } else {
          try {
            res.write(
              `event: error\ndata: ${JSON.stringify({
                error: "connection_error",
                message: errorMessage,
                code: (err as any).code,
              })}\n\n`,
            )
            res.write(`retry: 1000\n\n`)
          } catch {}
          res.end()
        }
      }
    })

    proxyReq.on("timeout", () => {
      ctx.logger.error("SSE proxy request timeout, reconnecting")
      proxyReq.destroy()
      if (!res.destroyed && !res.writableEnded) {
        setTimeout(() => {
          if (!res.destroyed && !res.writableEnded) {
            connectToUpstream()
          }
        }, 1000)
      }
    })

    proxyReq.end()
  }

  connectToUpstream()
}
