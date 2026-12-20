import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';

const load = (path: string) => parseYaml(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));

interface Operation {
  requestBody?: { content?: Record<string, { schema?: { $ref?: string } }> };
  responses: Record<string, { $ref?: string; content?: Record<string, { schema?: unknown }> }>;
}

interface Contract {
  paths: Record<string, Record<string, Operation>>;
  components: {
    responses: Record<string, { content?: Record<string, { schema?: { $ref?: string } }> }>;
  };
}

const openapi = load('contracts/openapi/openapi.yaml') as Contract;
const asyncapi = load('contracts/asyncapi/asyncapi.yaml') as {
  channels: Record<string, { publish?: unknown; subscribe?: unknown }>;
  components: {
    messages: Record<string, { payload: { $ref: string } }>;
    schemas: Record<string, { required: string[]; properties: Record<string, unknown> }>;
  };
};

const EXPECTED_ROUTES = [
  ['/api/auth/login', 'post'],
  ['/api/auth/me', 'get'],
  ['/api/applications', 'post'],
  ['/api/applications', 'get'],
  ['/api/applications/me', 'get'],
  ['/api/applications/{id}', 'get'],
  ['/api/applications/{id}', 'put'],
  ['/api/applications/{id}/submit', 'post'],
  ['/api/applications/{id}/start-review', 'post'],
  ['/api/applications/{id}/review', 'post'],
  ['/api/documents', 'post'],
  ['/api/documents/{id}', 'get'],
  ['/api/fees', 'post'],
  ['/api/fees/me', 'get'],
  ['/api/payments/checkout', 'post'],
  ['/api/payments/callback', 'post'],
  ['/api/notifications', 'get'],
  ['/api/notifications/{id}', 'patch'],
  ['/api/reports/applications', 'get'],
] as const;

const BODY_ROUTES = new Set([
  '/api/auth/login',
  '/api/applications',
  '/api/applications/{id}',
  '/api/applications/{id}/review',
  '/api/documents',
  '/api/fees',
  '/api/payments/checkout',
  '/api/payments/callback',
  '/api/notifications/{id}',
]);

describe('contract tests', () => {
  it('documents every REST route with a schema-backed success response', () => {
    for (const [path, method] of EXPECTED_ROUTES) {
      const operation = openapi.paths[path]?.[method];
      expect(operation, `${method.toUpperCase()} ${path}`).toBeDefined();
      const success = Object.entries(operation!.responses).find(([status]) =>
        status.startsWith('2'),
      );
      expect(success, `${method.toUpperCase()} ${path} success response`).toBeDefined();

      const resolved = success![1].$ref
        ? openapi.components.responses[success![1].$ref.split('/').pop()!]
        : success![1];
      expect(
        Object.values(resolved?.content ?? {}).some((media) => media.schema !== undefined),
        `${method.toUpperCase()} ${path} response schema`,
      ).toBe(true);
    }
  });

  it('documents request bodies and shared error responses on mutating routes', () => {
    for (const path of BODY_ROUTES) {
      expect(
        Object.values(openapi.paths[path]).some(
          (operation) => operation.requestBody?.content !== undefined,
        ),
        `${path} request body`,
      ).toBe(true);
    }

    for (const [path, method] of EXPECTED_ROUTES) {
      const operation = openapi.paths[path]![method]!;
      const responses = Object.values(operation.responses).map(
        (response) => response.$ref ?? JSON.stringify(response),
      );
      expect(
        responses.some((value) => value.includes('/components/responses/')),
        `${method.toUpperCase()} ${path} shares an error contract`,
      ).toBe(true);
    }

    for (const value of Object.values(openapi.components.responses)) {
      expect(value.content?.['application/json']?.schema?.$ref).toBe(
        '#/components/schemas/Error',
      );
    }
  });

  it('declares both publisher and consumer AsyncAPI operations for payment.completed', () => {
    const channel = asyncapi.channels['payment.completed'];
    expect(channel.publish).toBeDefined();
    expect(channel.subscribe).toBeDefined();

    const payloadRef =
      asyncapi.components.messages.PaymentCompleted?.payload?.$ref ?? '';
    const schemaName = payloadRef.split('/').pop();
    const schema = asyncapi.components.schemas[schemaName ?? ''];
    expect(schema).toBeDefined();
    expect([...schema!.required].sort()).toEqual(Object.keys(schema!.properties).sort());
  });
});
