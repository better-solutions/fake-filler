import * as v from 'valibot';
import { FieldTypeSchema, type FieldType, type TypedField } from './field-type';

/** The data locale of one fill: it applies to the whole person record. */
export const LocaleSchema = v.picklist(['en', 'ja']);
export type Locale = v.InferOutput<typeof LocaleSchema>;

/** Every locale, in the order the UI offers them. */
export const LOCALES: readonly Locale[] = LocaleSchema.options;

export function isLocale(value: unknown): value is Locale {
  return v.is(LocaleSchema, value);
}

/**
 * Field types only a Japanese person can fill: kana readings, romaji of a
 * Japanese name, and the prefecture. `state` (US address-level1) and `zip`
 * are not among them, so an EN form never flips to JA on their account.
 */
export const JA_ONLY_FIELD_TYPES: ReadonlySet<FieldType> = new Set<FieldType>([
  'kanaFull',
  'kanaFamily',
  'kanaGiven',
  'romajiName',
  'prefecture',
  'addressKana',
  'companyKana',
]);

/** Which locale a fill uses, and why it differs from the one asked for. */
export const LocaleDecisionSchema = v.object({
  locale: LocaleSchema,
  /** Set when a JA-only field overrode the requested locale. */
  upgrade: v.optional(v.object({ from: LocaleSchema, because: FieldTypeSchema })),
});
export type LocaleDecision = v.InferOutput<typeof LocaleDecisionSchema>;

/**
 * Whether only a Japanese person can fill this field: a JA-only type, or a
 * zip split into parts (〒 3+4; a US ZIP+4 split is never grouped).
 */
export function needsJa({ fieldType, part }: TypedField): boolean {
  return JA_ONLY_FIELD_TYPES.has(fieldType) || (fieldType === 'zip' && typeof part === 'object');
}

/**
 * Resolve one fill's locale from the requested one and every field
 * classified across all frames: any JA-only field forces JA, beating any
 * explicit EN choice.
 */
export function resolveLocale(requested: Locale, fields: Iterable<TypedField>): LocaleDecision {
  if (requested === 'ja') return { locale: 'ja' };
  for (const field of fields) {
    if (needsJa(field)) {
      return { locale: 'ja', upgrade: { from: requested, because: field.fieldType } };
    }
  }
  return { locale: requested };
}

/** The report's locale line: `JA · upgraded from EN because of kanaFamily`. */
export function describeLocale({ locale, upgrade }: LocaleDecision): string {
  const name = locale.toUpperCase();
  if (upgrade === undefined) return name;
  return `${name} · upgraded from ${upgrade.from.toUpperCase()} because of ${upgrade.because}`;
}
