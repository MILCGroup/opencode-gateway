import type { Logger } from "../../types.js"

export class ConsoleLogger implements Logger {
  private serviceName: string

  constructor(serviceName = "opencode-gateway") {
    this.serviceName = serviceName
  }

  private format(level: string, message: string, extra?: Record<string, unknown>): void {
    const prefix = `[${this.serviceName}]`
    if (extra && Object.keys(extra).length > 0) {
      console.log(`${prefix} ${level}: ${message}`, extra)
    } else {
      console.log(`${prefix} ${level}: ${message}`)
    }
  }

  info(message: string, extra?: Record<string, unknown>): void {
    this.format("info", message, extra)
  }

  warn(message: string, extra?: Record<string, unknown>): void {
    this.format("warn", message, extra)
  }

  error(message: string, extra?: Record<string, unknown>): void {
    this.format("error", message, extra)
  }

  debug(message: string, extra?: Record<string, unknown>): void {
    this.format("debug", message, extra)
  }
}
