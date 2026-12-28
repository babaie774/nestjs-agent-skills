# Example MCP server

The worked example of the [nestjs-mcp-servers](../skills/nestjs-mcp-servers/SKILL.md) skill:
one tool, one resource and one prompt over test data in memory. No database needed.

It is its own small app because `@nestjs/mcp` needs NestJS 12, and the shop API in
[`/example`](../example) is on NestJS 11. The two apps share no dependencies.

```bash
npm ci
npm run typecheck && npm test
npm run build && npm start     # http://127.0.0.1:3000/mcp
```
