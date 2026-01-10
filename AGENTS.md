# AGENTS.md

This file contains guidelines and commands for agentic coding agents working in this repository.

## Project Overview

Lightweight reverse proxy server with Google OAuth authentication for OpenCode. Built with TypeScript and Bun runtime. Also known as opencode-gateway.

## Commands

### Development & Production
```bash
# Development with file watching
bun run dev

# Production server
bun run start

# Run directly
bun proxy.ts

# Type checking
bun tsc --noEmit
```

### Testing
```bash
# Run all tests (when test framework is added)
bun test

# Run single test file
bun test path/to/test.test.ts
```

## Code Style Guidelines

### General Principles
- Keep code simple and functional
- Use TypeScript for type safety
- Use async/await for async operations
- Handle errors gracefully with try/catch blocks

### Imports
- Use ES6 import syntax
- Group imports: Node.js built-ins, external packages, then local modules
- Prefer named imports over default imports
```typescript
import http, { IncomingMessage, ServerResponse } from "http"
import httpProxy from "http-proxy"
import dotenv from "dotenv"
```

### Types
- Use interfaces for object shapes
- Prefer union types for discriminated unions
- Type annotations on function parameters and returns
```typescript
type TokenSuccess = {
  type: "success"
  refresh: string
  access: string
  expires: number
  projectId: string
}
type TokenPayload = TokenSuccess | { type: "failed"; error: string }
```

### Naming Conventions
- `PASCAL_CASE` for constants and environment variables
- `camelCase` for variables and functions
- `PascalCase` for types, interfaces, and classes
- Prefix boolean variables with `is`, `has`, `can`

### Functions
- Small, focused functions with single responsibility
- Arrow functions for callbacks and utilities
- Function declarations for main exported functions
```typescript
function parseCookies(req: IncomingMessage): Record<string, string> {
  // Implementation
}
const base64url = (buf: Buffer): string => buf.toString("base64").replace(/\+/g, "-")
```

### Error Handling
- Try/catch for async operations that might fail
- Return error objects or throw consistently
- Log with context and prefixes
```typescript
try {
  const result = await someAsyncOperation()
  return result
} catch (error) {
  console.error("[prefix] operation failed:", error)
  return { type: "failed", error: error.message }
}
```

### HTTP Handling
- Proper HTTP status codes
- Appropriate Content-Type headers
- URL objects for parsing request URLs
```typescript
if (pathname === "/health") {
  res.writeHead(200, { "Content-Type": "application/json" })
  res.end(JSON.stringify({ status: "ok" }))
  return
}
```

### Security
- Never log secrets or sensitive information
- Use crypto.timingSafeEqual for comparing sensitive data
- Validate and sanitize all inputs
- Secure cookie settings

### Environment Configuration
- dotenv for environment variable management
- Validate required variables on startup
- Provide sensible defaults for optional config

### Logging
- Prefixed console.log for informational messages
- console.error for errors with context
- Structured logging with relevant data
```typescript
console.log("[proxy] listening on port", PORT)
console.error("[auth] OAuth token exchange failed:", { status, error })
```


## File Structure
- `proxy.ts` - Main standalone server entry point
- `package.json` - Dependencies and scripts
- `tsconfig.json` - TypeScript configuration
- `.env` - Environment variables (not committed)

## Dependencies

### Runtime
- Bun >= 1.0.0 (required)

### Production
- `dotenv` - Environment variable management
- `http-proxy` - Reverse proxy functionality

### Development
- `@types/node` - Node.js type definitions
- `bun-types` - Bun-specific type definitions

## Testing Strategy

When adding tests:
- Test OAuth authentication flows thoroughly
- Test proxy functionality with different scenarios
- Test error handling paths
- Test WebSocket upgrade handling
- Use integration tests for end-to-end scenarios

## Security Considerations
- Validate all OAuth state parameters
- Use PKCE for OAuth flow
- Implement secure session management with HMAC signatures
- Never expose secrets in logs or responses
- Use HTTPS in production
- Validate redirect URLs

## Performance Notes
- Use streaming for large responses
- Implement proper timeout handling (fetchWithTimeout utility)
- Connection pooling for external requests
- Handle backpressure for SSE streams

# Log Streaming Usage Guide

This guide shows you how to use the log streaming feature to monitor your OpenCode server logs in real-time.

## Prerequisites

1. **Proxy server running**: Make sure your proxy is running on port 4096 (or your configured PORT)
2. **OpenCode server running**: The upstream OpenCode server should be running on port 4097 (or your configured TARGET_PORT)
3. **Authentication**: You need to be authenticated via Google OAuth (have a valid session cookie)

## Quick Start

### Option 1: Web UI (Easiest)

1. **Authenticate first** (if not already):
   ```
   http://localhost:4096/auth/google/start
   ```

2. **Open the log viewer**:
   ```
   http://localhost:4096/logs
   ```

3. **Click "Connect"** to start streaming logs

4. **View logs** in real-time as they appear

### Option 2: Programmatic Access

#### JavaScript/Browser

```javascript
// Connect to log stream
const eventSource = new EventSource('/logs/stream', { 
  withCredentials: true 
})

// Handle connection opened
eventSource.onopen = () => {
  console.log('✅ Log stream connected')
}

// Handle incoming log entries
eventSource.onmessage = (event) => {
  try {
    // Log entries may be JSON or plain text
    const data = event.data
    console.log('📝 Log entry:', data)
    
    // If JSON, parse it
    try {
      const logEntry = JSON.parse(data)
      console.log('Level:', logEntry.level)
      console.log('Message:', logEntry.message)
      console.log('Timestamp:', logEntry.timestamp)
    } catch {
      // Not JSON, treat as plain text
      console.log('Raw log:', data)
    }
  } catch (error) {
    console.error('Error processing log:', error)
  }
}

// Handle custom event types (if OpenCode server sends them)
eventSource.addEventListener('log', (event) => {
  console.log('Custom log event:', event.data)
})

// Handle errors
eventSource.onerror = (error) => {
  console.error('❌ Log stream error:', error)
  // EventSource will automatically retry
}

// Disconnect when done
// eventSource.close()
```

#### Node.js/Bun

```typescript
import { EventSource } from 'eventsource'

const eventSource = new EventSource('http://localhost:4096/logs/stream', {
  headers: {
    'Cookie': 'opencode_session=YOUR_SESSION_COOKIE'
  }
})

eventSource.onopen = () => {
  console.log('✅ Connected to log stream')
}

eventSource.onmessage = (event) => {
  console.log('📝 Log:', event.data)
}

eventSource.onerror = (error) => {
  console.error('❌ Error:', error)
}

// Cleanup
process.on('SIGINT', () => {
  eventSource.close()
  process.exit()
})
```

#### Python

```python
import requests
import json

url = 'http://localhost:4096/logs/stream'
headers = {
    'Cookie': 'opencode_session=YOUR_SESSION_COOKIE',
    'Accept': 'text/event-stream'
}

response = requests.get(url, headers=headers, stream=True)

for line in response.iter_lines():
    if line:
        line_str = line.decode('utf-8')
        if line_str.startswith('data: '):
            data = line_str[6:]  # Remove 'data: ' prefix
            try:
                log_entry = json.loads(data)
                print(f"[{log_entry.get('level', 'INFO')}] {log_entry.get('message', data)}")
            except json.JSONDecodeError:
                print(f"Log: {data}")
```

#### cURL (for testing)

```bash
# First, get your session cookie from browser dev tools or by authenticating
# Then use it in the request:

curl -N -H "Cookie: opencode_session=YOUR_SESSION_COOKIE" \
     -H "Accept: text/event-stream" \
     http://localhost:4096/logs/stream
```

## Endpoint Details

### `/logs/stream` (Recommended)

- **Method**: GET
- **Auth**: Required (session cookie)
- **Response**: Server-Sent Events (SSE) stream
- **Headers**:
  - `Accept: text/event-stream` (optional, auto-set)
  - `Last-Event-ID: <id>` (optional, for reconnection)
  - `Cookie: opencode_session=<token>` (required)

**Behavior**:
- Proxies to OpenCode server's `/global/event` endpoint
- Streams logs in real-time as they're generated
- Automatically reconnects on connection loss
- Supports `Last-Event-ID` header for resuming from a specific point

### `/logs`

- **Method**: GET
- **Auth**: Required
- **Response**: HTML page (if Accept header is not text/event-stream) or SSE stream
- **Behavior**: 
  - If Accept header includes `text/event-stream`: Proxies to OpenCode server's `/event` endpoint
  - Otherwise: Returns HTML log viewer UI
- **Features** (HTML UI):
  - Connect/Disconnect buttons
  - Real-time log display
  - Auto-scroll to latest
  - Clear logs button
  - Status indicator
  - Limits to 1000 most recent entries

## Log Format

The log format depends on what the OpenCode server sends. Common formats:

### JSON Format
```json
{
  "timestamp": "2024-01-15T10:30:45.123Z",
  "level": "INFO",
  "message": "Request processed",
  "service": "opencode-server",
  "extra": {
    "requestId": "abc123",
    "duration": 45
  }
}
```

### Plain Text Format
```
2024-01-15T10:30:45.123Z [INFO] Request processed
```

### SSE Event Format
```
data: {"level":"INFO","message":"Request processed"}

```

## Use Cases

### 1. Development Debugging

Monitor your OpenCode server logs while developing:

```javascript
const es = new EventSource('/logs/stream', { withCredentials: true })
es.onmessage = (e) => {
  const log = JSON.parse(e.data)
  if (log.level === 'ERROR') {
    console.error('🚨 Error detected:', log.message)
  }
}
```

### 2. Production Monitoring

Set up a monitoring dashboard:

```javascript
const logs = []
const es = new EventSource('/logs/stream', { withCredentials: true })

es.onmessage = (e) => {
  const log = JSON.parse(e.data)
  logs.push(log)
  
  // Keep only last 1000 logs
  if (logs.length > 1000) logs.shift()
  
  // Update dashboard
  updateDashboard(logs)
}
```

### 3. Error Alerting

Watch for errors and send alerts:

```javascript
const es = new EventSource('/logs/stream', { withCredentials: true })

es.onmessage = (e) => {
  const log = JSON.parse(e.data)
  if (log.level === 'ERROR' || log.level === 'FATAL') {
    sendAlert(log.message)
  }
}
```

### 4. Log Analysis

Collect logs for analysis:

```javascript
const logFile = []
const es = new EventSource('/logs/stream', { withCredentials: true })

es.onmessage = (e) => {
  logFile.push(JSON.parse(e.data))
}

// Save periodically
setInterval(() => {
  fs.writeFileSync('logs.json', JSON.stringify(logFile, null, 2))
}, 60000) // Save every minute
```

## Troubleshooting

### "401 Unauthorized"

**Problem**: Not authenticated

**Solution**:
1. Visit `http://localhost:4096/auth/google/start`
2. Complete OAuth flow
3. Ensure cookies are enabled
4. Include `withCredentials: true` in EventSource

### "Connection Refused" or "502 Bad Gateway"

**Problem**: OpenCode server not running or unreachable

**Solution**:
1. Check OpenCode server is running on port 4097
2. Verify `TARGET_HOST` and `TARGET_PORT` in proxy config
3. Check proxy logs: `[logs] upstream error`

### "404 Not Found"

**Problem**: OpenCode server doesn't have log streaming endpoint

**Solution**:
- Use `/logs/stream` which proxies to `/global/event`
- Use `/logs` with `Accept: text/event-stream` which proxies to `/event`
- Check OpenCode server version supports log streaming
- Verify OpenCode server is configured correctly

### No Logs Appearing

**Problem**: OpenCode server not generating logs or endpoint issue

**Solution**:
1. Check OpenCode server logs directly (if accessible)
2. Verify OpenCode server has log streaming enabled
3. Check proxy logs for upstream connection status
4. Try `/logs` UI to see connection status

### Connection Keeps Dropping

**Problem**: Network issues or timeout

**Solution**:
1. EventSource automatically retries
2. Use `Last-Event-ID` header for reconnection
3. Check network stability
4. Verify proxy and OpenCode server are on same network

## Advanced Usage

### Reconnection with Last-Event-ID

```javascript
let lastEventId = null

const connect = () => {
  const headers = {}
  if (lastEventId) {
    headers['Last-Event-ID'] = lastEventId
  }
  
  const es = new EventSource('/logs/stream', { 
    withCredentials: true,
    headers 
  })
  
  es.onmessage = (e) => {
    lastEventId = e.lastEventId || Date.now().toString()
    // Process log...
  }
  
  es.onerror = () => {
    es.close()
    setTimeout(connect, 1000) // Reconnect after 1s
  }
}

connect()
```

### Filtering Logs by Level

```javascript
const es = new EventSource('/logs/stream', { withCredentials: true })

es.onmessage = (e) => {
  const log = JSON.parse(e.data)
  
  // Only show errors and warnings
  if (['ERROR', 'WARN', 'FATAL'].includes(log.level)) {
    console.error(`[${log.level}]`, log.message)
  }
}
```

### Custom Event Types

If OpenCode server sends custom event types:

```javascript
const es = new EventSource('/logs/stream', { withCredentials: true })

// Listen for specific event types
es.addEventListener('error', (e) => {
  console.error('Error event:', e.data)
})

es.addEventListener('warning', (e) => {
  console.warn('Warning event:', e.data)
})
```

## Security Notes

- **Authentication Required**: Log streaming requires valid session cookie
- **HTTPS in Production**: Use HTTPS for production deployments
- **Cookie Security**: Session cookies are HttpOnly and SameSite=Lax
- **CORS**: Properly configured for authenticated requests
- **No Log Storage**: Proxy doesn't store logs, only streams them

## Performance

- **Low Overhead**: SSE is efficient for one-way streaming
- **Automatic Reconnection**: EventSource handles reconnection
- **Backpressure Handling**: Proxy handles slow clients gracefully
- **Connection Limits**: Browser limits (usually 6 per domain)

## Examples Repository

See the `/logs` endpoint source code in `proxy.ts` (around line 208) and the log viewer HTML in `src/views/index.ts` for a complete working example of a log viewer implementation.
