import * as v from 'valibot';

/**
 * The v1 field-type taxonomy (no payment). `generic` is what the classifier
 * returns when no signal matched.
 */
export const FIELD_TYPES = [
  // Name + kana
  'fullName',
  'familyName',
  'givenName',
  'kanaFull',
  'kanaFamily',
  'kanaGiven',
  'romajiName',
  // Contact + account
  'email',
  'emailConfirm',
  'phone',
  'username',
  'password',
  'passwordConfirm',
  // Address
  'zip',
  'prefecture',
  'state',
  'city',
  'street',
  'building',
  'addressKana',
  'country',
  // Personal + org + misc
  'birthdate',
  'age',
  'gender',
  'company',
  'companyKana',
  'department',
  'jobTitle',
  'url',
  'freeText',
  'generic',
] as const;

export const FieldTypeSchema = v.picklist(FIELD_TYPES);
export type FieldType = v.InferOutput<typeof FieldTypeSchema>;

/** A date part: what a Y/M/D field (or a `bday-year` autocomplete) holds. */
export const DatePartSchema = v.picklist(['year', 'month', 'day']);
export type DatePart = v.InferOutput<typeof DatePartSchema>;

/**
 * A positional part of a split group: slice `index` of `of`, cut from the
 * canonical value at its separators (zip 3+4, phone 3 parts, 姓/名).
 */
export const SlicePartSchema = v.object({
  index: v.pipe(v.number(), v.integer(), v.minValue(0)),
  of: v.pipe(v.number(), v.integer(), v.minValue(2)),
});
export type SlicePart = v.InferOutput<typeof SlicePartSchema>;

/** Which part of a split value a field holds. */
export const FieldPartSchema = v.union([DatePartSchema, SlicePartSchema]);
export type FieldPart = v.InferOutput<typeof FieldPartSchema>;

/** A part as the report shows it: `year`, `1/2`. */
export function describePart(part: FieldPart): string {
  return typeof part === 'string' ? part : `${String(part.index + 1)}/${String(part.of)}`;
}

/**
 * The signal that decided a field's type, strongest first: `rule` is a
 * user's field rule. `generic` means no signal matched.
 */
export const DecidedBySchema = v.picklist([
  'rule',
  'autocomplete',
  'type',
  'label',
  'name',
  'placeholder',
  'generic',
]);
export type DecidedBy = v.InferOutput<typeof DecidedBySchema>;

/** Which of the record's phones a field holds. */
export const PhoneLineSchema = v.picklist(['mobile', 'landline']);
export type PhoneLine = v.InferOutput<typeof PhoneLineSchema>;

/** Label cues about how to render a value; the format step decides whether to honour them. */
export const KanaScriptSchema = v.picklist(['katakana', 'hiragana']);
export type KanaScript = v.InferOutput<typeof KanaScriptSchema>;

export const FormatHintsSchema = v.object({
  /** An explicit script cue: 全角カナ / カタカナ, ひらがな. */
  script: v.optional(KanaScriptSchema),
  /** The script the label word itself is written in: ふりがな → hiragana, フリガナ / セイ → katakana. */
  labelScript: v.optional(KanaScriptSchema),
  width: v.optional(v.picklist(['full', 'half'])),
  noHyphen: v.optional(v.literal(true)),
  /** A date pattern spelled out in the label, normalised to e.g. `mm/dd/yyyy`. */
  datePattern: v.optional(v.string()),
  /** Which of the record's phones a phone field wants (携帯 / 自宅, or split parts' `maxlength`s). */
  phoneLine: v.optional(PhoneLineSchema),
});
export type FormatHints = v.InferOutput<typeof FormatHintsSchema>;

/** A field's type and, for a split-group member, its part. */
export const TypedFieldSchema = v.object({
  fieldType: FieldTypeSchema,
  part: v.optional(FieldPartSchema),
});
export type TypedField = v.InferOutput<typeof TypedFieldSchema>;

/** What the classifier says about one field. */
export interface Classification extends TypedField {
  formatHints: FormatHints;
  decidedBy: DecidedBy;
}
