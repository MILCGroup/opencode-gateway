import fs from "fs"
import path from "path"
import type { TokenStorage, TokenSuccess } from "../../types.js"

export class FileTokenStorage implements TokenStorage {
  private tokenPath: string

  constructor(tokenPath: string) {
    this.tokenPath = tokenPath
  }

  load(): TokenSuccess | null {
    try {
      const raw = fs.readFileSync(this.tokenPath, "utf8")
      const parsed = JSON.parse(raw)
      if (typeof parsed !== "object" || !parsed) return null
      if ("access" in parsed && "refresh" in parsed) {
        return parsed as TokenSuccess
      }
      return null
    } catch {
      return null
    }
  }

  save(token: TokenSuccess): void {
    const dir = path.dirname(this.tokenPath)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(this.tokenPath, JSON.stringify(token, null, 2))
  }

  delete(): void {
    try {
      if (fs.existsSync(this.tokenPath)) {
        fs.unlinkSync(this.tokenPath)
      }
    } catch {
    }
  }
}
