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

/** Which part of a split value a field holds. */
export const FieldPartSchema = v.picklist(['year', 'month', 'day']);
export type FieldPart = v.InferOutput<typeof FieldPartSchema>;

/**
 * The signal that decided a field's type, strongest first. `generic` means
 * no signal matched.
 */
export const DecidedBySchema = v.picklist([
  'autocomplete',
  'type',
  'label',
  'name',
  'placeholder',
  'generic',
]);
export type DecidedBy = v.InferOutput<typeof DecidedBySchema>;

/** Label cues about how to render a value; the format step decides whether to honour them. */
export const FormatHintsSchema = v.object({
  script: v.optional(v.picklist(['katakana', 'hiragana'])),
  width: v.optional(v.picklist(['full', 'half'])),
  noHyphen: v.optional(v.literal(true)),
  /** A date pattern spelled out in the label, normalised to e.g. `mm/dd/yyyy`. */
  datePattern: v.optional(v.string()),
});
export type FormatHints = v.InferOutput<typeof FormatHintsSchema>;

/** What the classifier says about one field. */
export interface Classification {
  fieldType: FieldType;
  part?: FieldPart;
  formatHints: FormatHints;
  decidedBy: DecidedBy;
}
