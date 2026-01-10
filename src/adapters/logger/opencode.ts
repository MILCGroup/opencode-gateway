import type { Logger } from "../../types.js"

export interface OpenCodeLogFunction {
  (data: {
    service: string
    level: "info" | "warn" | "error" | "debug"
    message: string
    extra?: Record<string, unknown>
  }): Promise<void>
}

export class OpenCodeLogger implements Logger {
  private logFn: OpenCodeLogFunction
  private serviceName: string

  constructor(logFn: OpenCodeLogFunction, serviceName = "opencode-auth-proxy") {
    this.logFn = logFn
    this.serviceName = serviceName
  }

  async info(message: string, extra?: Record<string, unknown>): Promise<void> {
    await this.logFn({
      service: this.serviceName,
      level: "info",
      message,
      extra,
    })
  }

  async warn(message: string, extra?: Record<string, unknown>): Promise<void> {
    await this.logFn({
      service: this.serviceName,
      level: "warn",
      message,
      extra,
    })
  }

  async error(message: string, extra?: Record<string, unknown>): Promise<void> {
    await this.logFn({
      service: this.serviceName,
      level: "error",
      message,
      extra,
    })
  }

  async debug(message: string, extra?: Record<string, unknown>): Promise<void> {
    await this.logFn({
      service: this.serviceName,
      level: "debug",
      message,
      extra,
    })
  }
}
