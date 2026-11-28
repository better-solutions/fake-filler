import * as v from 'valibot';

/** Parse untrusted input at a boundary; `undefined` when it does not match. */
export function parseWith<T extends v.GenericSchema>(
  schema: T,
  input: unknown,
): v.InferOutput<T> | undefined {
  const result = v.safeParse(schema, input);
  return result.success ? result.output : undefined;
}
