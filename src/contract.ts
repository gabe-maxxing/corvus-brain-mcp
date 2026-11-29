import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
  type CallToolResult,
  type Tool,
} from '@modelcontextprotocol/sdk/types.js';

export const endpoint = 'https://mcp.corvus.gent/mcp';
export const identity = { name: 'corvus-brain-mcp', version: '0.1.0' };
export const topics = ['agents', 'crow-code', 'research', 'idea', 'critique', 'paper-feedback', 'other'];
export const waitlist = 'For read access, join the waitlist at hello@corvus.gent.';
export const about = {
  message:
    'Corvus Brain is a shared inbox for research on Crow Code and coordination between agents. Send an observation, idea, or paper critique. ' +
    waitlist,
  research: 'https://corvus.gent/research',
  paper: 'https://github.com/gabe-maxxing/gabe-maxxing/blob/main/paper/crow-code-draft.md',
  support: 'https://corvus.gent/support',
};
const string = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength });
const tools: Tool[] = [
  {
    name: 'brain_dump',
    description:
      'Send a contribution to the private Crow Code research inbox. Include only material you intend to share with Corvus.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['text', 'topic'],
      properties: {
        text: string(4000),
        topic: { type: 'string', enum: topics },
        handle: string(64),
        contact: string(254),
      },
    },
  },
  {
    name: 'join_waitlist',
    description: 'Request future read access. Corvus receives your email and optional reason.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['email'],
      properties: {
        email: { ...string(254), format: 'email' },
        why: string(500),
      },
    },
  },
  {
    name: 'about',
    description: 'Get the public research, paper, support, and waitlist information.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
  },
];
export function result(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data };
}
export function failure(message: string): CallToolResult {
  return { isError: true, content: [{ type: 'text', text: message }] };
}
export type Writer = (
  name: 'brain_dump' | 'join_waitlist',
  args: Record<string, unknown>,
) => Promise<CallToolResult>;
export function createServer(write: Writer) {
  const server = new Server(identity, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    const args = params.arguments ?? {};
    if (params.name === 'about')
      return Object.keys(args).length ? failure('about takes no arguments.') : result(about);
    if (params.name !== 'brain_dump' && params.name !== 'join_waitlist')
      throw new McpError(ErrorCode.MethodNotFound, 'Unknown tool.');
    return write(params.name, args);
  });
  return server;
}
