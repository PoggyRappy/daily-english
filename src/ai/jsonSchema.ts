// zod → JSON Schema，給 AI 的結構化輸出用。每個物件都加上 additionalProperties: false。
import { z } from 'zod';

function closeObjects(node: unknown): void {
  if (Array.isArray(node)) {
    node.forEach(closeObjects);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  if (obj.type === 'object') obj.additionalProperties = false;
  Object.values(obj).forEach(closeObjects);
}

export function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema) as Record<string, unknown>;
  delete json.$schema;
  closeObjects(json);
  return json;
}
