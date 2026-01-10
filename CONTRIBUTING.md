# Contributing to OpenCode Gateway

Thank you for your interest in contributing to OpenCode Gateway! This document provides guidelines and instructions for contributing.

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) >= 1.0.0
- Node.js knowledge
- TypeScript experience
- Git

### Development Setup

1. **Fork and clone the repository:**
   ```bash
   git clone https://github.com/milcgroup/opencode-gateway.git
   cd opencode-gateway
   ```

2. **Install dependencies:**
   ```bash
   bun install
   ```

3. **Set up environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Run the development server:**
   ```bash
   bun run dev
   ```

5. **Run tests:**
   ```bash
   bun test
   ```

6. **Type check:**
   ```bash
   bun tsc --noEmit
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
- Use `crypto.timingSafeEqual` for comparing sensitive data
- Validate and sanitize all inputs
- Secure cookie settings

### Logging

- Prefixed `console.log` for informational messages
- `console.error` for errors with context
- Structured logging with relevant data

```typescript
console.log("[proxy] listening on port", PORT)
console.error("[auth] OAuth token exchange failed:", { status, error })
```

## Project Structure

```
opencode-gateway/
├── proxy.ts                    # Main entry point
├── src/
│   ├── types.ts                # Type definitions
│   ├── config.ts               # Configuration loader
│   ├── core/                   # Pure logic modules
│   │   ├── auth.ts             # OAuth & PKCE
│   │   ├── session.ts          # Session management
│   │   ├── proxy.ts            # Proxy logic
│   │   ├── headers.ts          # Security headers
│   │   └── http-utils.ts       # HTTP utilities
│   ├── adapters/               # Implementations
│   │   ├── logger/             # Logging adapters
│   │   ├── storage/            # Token storage
│   │   └── proxy/              # Proxy server
│   ├── middleware/             # Coordination
│   │   └── auth-flow.ts        # Auth flow
│   └── views/                  # HTML templates
└── tests/                      # Test suite
```

## Testing

### Running Tests

```bash
# Run all tests
bun test

# Run a specific test file
bun test path/to/test.test.ts
```

### Writing Tests

- Test OAuth authentication flows thoroughly
- Test proxy functionality with different scenarios
- Test error handling paths
- Test WebSocket upgrade handling
- Use integration tests for end-to-end scenarios

### Test Structure

Tests are located in the `tests/` directory and mirror the `src/` structure. Use the test helpers in `tests/helpers/` for creating mock contexts.

## Submitting Contributions

### Process

1. **Create a branch:**
   ```bash
   git checkout -b feature/your-feature-name
   # or
   git checkout -b fix/your-bug-fix
   ```

2. **Make your changes:**
   - Follow the code style guidelines
   - Write or update tests as needed
   - Update documentation if necessary

3. **Test your changes:**
   ```bash
   bun test
   bun tsc --noEmit
   ```

4. **Commit your changes:**
   ```bash
   git add .
   git commit -m "Description of your changes"
   ```
   
   Use clear, descriptive commit messages. Follow conventional commits if possible:
   - `feat: add new feature`
   - `fix: fix bug`
   - `docs: update documentation`
   - `test: add tests`
   - `refactor: refactor code`

5. **Push to your fork:**
   ```bash
   git push origin feature/your-feature-name
   ```

6. **Create a Pull Request:**
   - Provide a clear description of your changes
   - Reference any related issues
   - Ensure all tests pass
   - Request review from maintainers

### Pull Request Guidelines

- Keep PRs focused and small when possible
- Include tests for new features
- Update documentation for user-facing changes
- Ensure all tests pass
- Follow the existing code style

## Areas for Contribution

We welcome contributions in these areas:

- **Integration tests** - End-to-end testing scenarios
- **Additional storage adapters** - Support for different token storage backends
- **Performance optimizations** - Improve proxy performance
- **Documentation improvements** - Better docs, examples, guides
- **Security enhancements** - Additional security features
- **Bug fixes** - Fix issues and improve stability

## Security Considerations

When contributing:

- Validate all OAuth state parameters
- Use PKCE for OAuth flow
- Implement secure session management with HMAC signatures
- Never expose secrets in logs or responses
- Use HTTPS in production
- Validate redirect URLs

## Questions?

If you have questions about contributing:

- Check existing documentation
- Open an issue for discussion
- Ask in your pull request

## Code of Conduct

- Be respectful and inclusive
- Welcome newcomers and help them learn
- Focus on constructive feedback
- Respect different viewpoints and experiences

Thank you for contributing to OpenCode Gateway!
