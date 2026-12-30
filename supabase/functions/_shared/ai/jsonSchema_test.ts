import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { DOCUMENT_VERDICT_JSON_SCHEMA } from './prompts/documentValidation.ts';
import { IDENTITY_EXTRACTION_JSON_SCHEMA } from './prompts/identityExtraction.ts';
import { geminiSchemaToJsonSchema, isStrictCompatible } from './jsonSchema.ts';

Deno.test(
  'geminiSchemaToJsonSchema - receipt verdict schema; optional fields rule out OpenAI strict',
  () => {
    const out = geminiSchemaToJsonSchema(DOCUMENT_VERDICT_JSON_SCHEMA, 'openai');
    assertEquals(out, {
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['valid', 'likely_valid', 'unclear', 'invalid'] },
        confidence: { type: 'number' },
        summary: { type: 'string' },
        has_amount: { type: 'boolean' },
        has_date: { type: 'boolean' },
        has_reference: { type: 'boolean' },
        extracted_amount: { type: ['number', 'null'] },
        extracted_date: { type: ['string', 'null'] },
      },
      required: ['verdict', 'confidence', 'summary', 'has_amount', 'has_date', 'has_reference'],
      additionalProperties: false,
    });
    assertEquals(isStrictCompatible(out), false);
  }
);

Deno.test(
  'geminiSchemaToJsonSchema - nested arrays, nullable enums; Anthropic drops size constraints',
  () => {
    const gemini = {
      type: 'OBJECT',
      propertyOrdering: ['rows'],
      properties: {
        title: { type: 'STRING', description: 'A property named title stays' },
        rows: {
          type: 'ARRAY',
          minItems: 1,
          maxItems: 5,
          items: {
            type: 'object',
            properties: { tone: { type: 'string', enum: ['warm', 'brief'], nullable: true } },
            required: ['tone'],
          },
        },
        score: { type: 'INTEGER', minimum: 0, maximum: 10 },
      },
      required: ['title', 'rows', 'score'],
    };
    const row = {
      type: 'object',
      properties: {
        tone: { anyOf: [{ type: 'string', enum: ['warm', 'brief'] }, { type: 'null' }] },
      },
      required: ['tone'],
      additionalProperties: false,
    };

    const openai = geminiSchemaToJsonSchema(gemini, 'openai');
    assertEquals(openai, {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'A property named title stays' },
        rows: { type: 'array', minItems: 1, maxItems: 5, items: row },
        score: { type: 'integer', minimum: 0, maximum: 10 },
      },
      required: ['title', 'rows', 'score'],
      additionalProperties: false,
    });
    assertEquals(isStrictCompatible(openai), true);
    assertEquals(geminiSchemaToJsonSchema(gemini, 'anthropic').properties, {
      title: { type: 'string', description: 'A property named title stays' },
      rows: { type: 'array', items: row },
      score: { type: 'integer' },
    });
  }
);

Deno.test('geminiSchemaToJsonSchema - does not modify the input schema', () => {
  const input = { type: 'OBJECT', properties: { a: { type: 'STRING', nullable: true } } };
  const copy = structuredClone(input);
  geminiSchemaToJsonSchema(input, 'anthropic');
  assertEquals(input, copy);
});

Deno.test(
  'geminiSchemaToJsonSchema - identity schema: a nullable enum is anyOf, null listed once',
  () => {
    for (const dialect of ['anthropic', 'openai'] as const) {
      const out = geminiSchemaToJsonSchema(IDENTITY_EXTRACTION_JSON_SCHEMA, dialect);
      const props = out.properties as Record<string, Record<string, unknown>>;
      assertEquals(props.sex, {
        anyOf: [{ type: 'string', enum: ['male', 'female'] }, { type: 'null' }],
      });
      assertEquals(props.full_name, { type: ['string', 'null'] });
      for (const prop of Object.values(props)) {
        if (Array.isArray(prop.enum)) assertEquals(new Set(prop.enum).size, prop.enum.length);
        if (Array.isArray(prop.type) && prop.enum) throw new Error('enum beside a type array');
      }
    }
  }
);
