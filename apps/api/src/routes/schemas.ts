type Kind = "string" | "boolean" | "number";

/**
 * A small JSON schema for request bodies, used by Swagger and to reject wrong types.
 * Field rules (lengths, formats) live in @signalboard/core so the web app shares them.
 */
export function body(fields: Record<string, Kind>, required: string[] = Object.keys(fields)) {
  return {
    type: "object",
    properties: Object.fromEntries(Object.entries(fields).map(([k, type]) => [k, { type }])),
    required,
  } as const;
}

export const bearer = { security: [{ bearer: [] }] };

export function params(...names: string[]) {
  return {
    type: "object",
    properties: Object.fromEntries(names.map((n) => [n, { type: "string" }])),
    required: names,
  } as const;
}
