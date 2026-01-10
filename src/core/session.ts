import crypto from "crypto"
import type { RequestContext } from "../types.js"

export function signSession(ctx: RequestContext): string {
  const sessionData = Buffer.from("authenticated", "utf8").toString("base64url")
  const signature = crypto.createHmac("sha256", ctx.config.sessionSecret).update(sessionData).digest("hex")
  return `${sessionData}.${signature}`
}

export function verifySession(token: string, ctx: RequestContext): boolean {
  const [sessionPart, signature] = token.split(".")
  if (!sessionPart || !signature) return false
  
  try {
    const expected = crypto.createHmac("sha256", ctx.config.sessionSecret).update(sessionPart).digest("hex")
    const signatureBuf = Buffer.from(signature, "utf8")
    const expectedBuf = Buffer.from(expected, "utf8")
    
    if (signatureBuf.length !== expectedBuf.length) {
      return false
    }
    
    return crypto.timingSafeEqual(signatureBuf, expectedBuf)
  } catch {
    return false
  }
}
