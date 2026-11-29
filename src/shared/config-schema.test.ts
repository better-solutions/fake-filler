import { describe, expect, it } from 'vitest';
import { configJsonSchema } from './config-schema';
import { SCHEMA_VERSION } from './settings';

describe('configJsonSchema', () => {
  it('describes the config file, $schema included', () => {
    const schema: unknown = JSON.parse(configJsonSchema());
    expect(schema).toMatchObject({
      $schema: 'http://json-schema.org/draft-07/schema#',
      type: 'object',
      properties: {
        $schema: { type: 'string' },
        format: { const: 'form-filler-config' },
        schemaVersion: { const: SCHEMA_VERSION },
        rules: { type: 'array' },
        overrides: { type: 'array' },
        settings: { type: 'object' },
      },
    });
    expect(schema).toHaveProperty('required', [
      'format',
      'schemaVersion',
      'name',
      'exportedAt',
      'rules',
      'overrides',
      'settings',
    ]);
  });
});
