import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export function loadView(name: string): string {
  const viewPath = path.join(__dirname, `${name}.html`)
  return fs.readFileSync(viewPath, "utf8")
}

export const logViewer = () => loadView("log-viewer")
export const sseTest = () => loadView("sse-test")
