/**
 * Converts a Gemini `responseSchema` (OpenAPI 3.0 subset: upper-case types, `nullable`,
 * `propertyOrdering`) into standard JSON Schema for Anthropic structured outputs and OpenAI
 * `json_schema` response formats. Feature code keeps writing one Gemini schema per prompt.
 * A nullable field becomes `type: [t, 'null']`; a nullable enum becomes
 * `anyOf: [{type: t, enum: [...]}, {type: 'null'}]`, with null listed once.
 */

type Schema = Record<string, unknown>;

export type JsonSchemaDialect = 'anthropic' | 'openai';

/** Keywords Anthropic structured outputs reject; zod still enforces them after the call. */
const ANTHROPIC_UNSUPPORTED = new Set([
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minLength',
  'maxLength',
  'pattern',
  'minItems',
  'maxItems',
  'uniqueItems',
]);

const GEMINI_ONLY = new Set(['nullable', 'propertyOrdering', 'example', 'title']);

function convertNode(node: unknown, dialect: JsonSchemaDialect, closeObjects = true): unknown {
  if (Array.isArray(node)) {
    return node.map((n) => convertNode(n, dialect, closeObjects));
  }
  if (!node || typeof node !== 'object') return node;
  const src = node as Schema;
  const out: Schema = {};

  for (const [key, value] of Object.entries(src)) {
    if (GEMINI_ONLY.has(key)) continue;
    if (dialect === 'anthropic' && ANTHROPIC_UNSUPPORTED.has(key)) continue;
    if (key === 'type' && typeof value === 'string') {
      out.type = value.toLowerCase();
    } else if (key === 'properties' && value && typeof value === 'object') {
      out.properties = Object.fromEntries(
        Object.entries(value as Schema).map(([name, child]) => [
          name,
          convertNode(child, dialect, closeObjects),
        ])
      );
    } else if (key === 'items' || key === 'anyOf') {
      out[key] = convertNode(value, dialect, closeObjects);
    } else {
      out[key] = value;
    }
  }

  if (src.nullable === true && typeof out.type === 'string') {
    // Anthropic rejects an enum beside `type: [t, 'null']` (the null fails the declared type),
    // so a nullable enum becomes anyOf; OpenAI accepts the same shape.
    if (Array.isArray(out.enum)) {
      const { type, enum: values, ...rest } = out;
      return {
        ...rest,
        anyOf: [
          { type, enum: values.filter((v) => v !== null) },
          {
            type: 'null',
          },
        ],
      };
    }
    out.type = [out.type, 'null'];
  }
  if (
    closeObjects &&
    (out.type === 'object' || (Array.isArray(out.type) && out.type.includes('object')))
  ) {
    out.properties ??= {};
    out.additionalProperties = false;
  }
  return out;
}

export function geminiSchemaToJsonSchema(
  schema: Record<string, unknown>,
  dialect: JsonSchemaDialect
): Record<string, unknown> {
  return convertNode(schema, dialect) as Record<string, unknown>;
}

/**
 * Tool parameters for Claude and OpenAI function calling. Objects stay open: a Gemini OBJECT
 * with no `properties` means any object there, and the tool registry validates the arguments.
 */
export function toolParametersToJsonSchema(
  schema: Record<string, unknown>
): Record<string, unknown> {
  return convertNode(schema, 'openai', false) as Record<string, unknown>;
}

/**
 * OpenAI strict mode needs every property listed in `required` on every object. Gemini schemas
 * often leave fields optional, so strict is used only when the converted schema qualifies.
 */
export function isStrictCompatible(schema: unknown): boolean {
  if (Array.isArray(schema)) return schema.every(isStrictCompatible);
  if (!schema || typeof schema !== 'object') return true;
  const node = schema as Schema;
  if (node.properties && typeof node.properties === 'object') {
    const names = Object.keys(node.properties as Schema);
    const required = new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
    if (!names.every((n) => required.has(n))) return false;
    if (!Object.values(node.properties as Schema).every(isStrictCompatible)) {
      return false;
    }
  }
  if (node.items !== undefined && !isStrictCompatible(node.items)) return false;
  if (node.anyOf !== undefined && !isStrictCompatible(node.anyOf)) return false;
  return true;
}
