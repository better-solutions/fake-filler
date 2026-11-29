import { toJsonSchema } from '@valibot/to-json-schema';
import * as v from 'valibot';
import { ConfigFileSchema } from './team';

export { SCHEMA_FILE } from './team';

/** The file shape plus the `$schema` pointer editors read; the extension ignores it. */
const EditableConfigFileSchema = v.object({
  $schema: v.optional(v.string()),
  ...ConfigFileSchema.entries,
});

/**
 * The JSON Schema for hand-editing a config file, from the same valibot
 * schemas the import validates with. Save-time checks (regex, selectors,
 * templates) are not expressible here; import still runs them.
 */
export function configJsonSchema(): string {
  const schema = toJsonSchema(EditableConfigFileSchema, { errorMode: 'ignore' });
  return `${JSON.stringify({ ...schema, title: 'Form Filler config' }, null, 2)}\n`;
}
