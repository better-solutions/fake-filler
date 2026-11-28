import type { LocaleDecision } from '../../src/shared/locale';
import type { FieldResult, FillReport } from '../../src/shared/report';

/** One field's report line, reduced to what is stable across runs. */
type NormalizedField = Pick<
  FieldResult,
  'key' | 'fieldType' | 'part' | 'decidedBy' | 'outcome' | 'value'
>;

export interface NormalizedReport {
  /** The fixture path, not the origin: ports and hosts may differ between runs. */
  page: string;
  seed: number;
  locale: LocaleDecision;
  fields: NormalizedField[];
}

/**
 * Normalise a fill report for snapshotting: timings, origins and ids are
 * dropped; fields stay in DOM order with only their classification, outcome
 * and value.
 */
export function normalizeReport(report: FillReport): NormalizedReport {
  return {
    page: new URL(report.pageUrl).pathname,
    seed: report.seed,
    locale: report.locale,
    fields: report.fields.map(({ key, fieldType, part, decidedBy, outcome, value }) => ({
      key,
      fieldType,
      ...(part === undefined ? {} : { part }),
      decidedBy,
      outcome,
      value,
    })),
  };
}
