import 'reflect-metadata';
import type { Client } from '@modelcontextprotocol/client';
import { connectMcpClient } from '@nestjs/mcp/testing';
import { Test, type TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

describe('orders MCP server', () => {
  let moduleRef: TestingModule;
  let client: Client;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    client = await connectMcpClient(moduleRef);
  });

  afterAll(async () => {
    await client?.close();
    await moduleRef?.close();
  });

  it('finds paid orders, newest first, without internal fields', async () => {
    const result = await client.callTool({ name: 'search_orders', arguments: { status: 'paid' } });

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({
      orders: [
        { id: 'o-3', status: 'paid', totalCents: 5100 },
        { id: 'o-1', status: 'paid', totalCents: 2400 },
      ],
    });
  });

  it('refuses a status that is not in the schema', async () => {
    const result = await client.callTool({ name: 'search_orders', arguments: { status: 'lost' } });

    expect(result.isError).toBe(true);
  });

  it('reads one order as a resource', async () => {
    const { contents } = await client.readResource({ uri: 'orders://o-2' });

    expect(JSON.parse((contents[0] as { text: string }).text)).toEqual({
      id: 'o-2',
      status: 'pending',
      totalCents: 900,
    });
  });

  it('answers "not found" for an unknown order', async () => {
    await expect(client.readResource({ uri: 'orders://nope' })).rejects.toThrow('Resource not found');
  });

  it('fills the prompt with its argument', async () => {
    const { messages } = await client.getPrompt({ name: 'summarize_orders', arguments: { status: 'paid' } });

    expect(messages[0].content).toMatchObject({ type: 'text', text: expect.stringContaining('"paid"') });
  });
});
