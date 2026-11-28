/**
 * The 50 US states with the 3-digit ZIP prefixes USPS assigns to each, so a
 * generated ZIP always belongs to the generated state. Vendored because
 * faker's `en` locale has no state-to-ZIP table (only `en_US` does).
 */

export interface UsState {
  name: string;
  code: string;
  /** Inclusive ranges of 3-digit ZIP prefixes. */
  zipPrefixes: NonEmptyList<readonly [number, number]>;
}

type NonEmptyList<T> = readonly [T, ...T[]];

export const US_STATES: NonEmptyList<UsState> = [
  { name: 'Alabama', code: 'AL', zipPrefixes: [[350, 369]] },
  { name: 'Alaska', code: 'AK', zipPrefixes: [[995, 999]] },
  { name: 'Arizona', code: 'AZ', zipPrefixes: [[850, 865]] },
  { name: 'Arkansas', code: 'AR', zipPrefixes: [[716, 729]] },
  { name: 'California', code: 'CA', zipPrefixes: [[900, 961]] },
  { name: 'Colorado', code: 'CO', zipPrefixes: [[800, 816]] },
  { name: 'Connecticut', code: 'CT', zipPrefixes: [[60, 69]] },
  { name: 'Delaware', code: 'DE', zipPrefixes: [[197, 199]] },
  { name: 'Florida', code: 'FL', zipPrefixes: [[320, 349]] },
  { name: 'Georgia', code: 'GA', zipPrefixes: [[300, 319]] },
  { name: 'Hawaii', code: 'HI', zipPrefixes: [[967, 968]] },
  { name: 'Idaho', code: 'ID', zipPrefixes: [[832, 838]] },
  { name: 'Illinois', code: 'IL', zipPrefixes: [[600, 629]] },
  { name: 'Indiana', code: 'IN', zipPrefixes: [[460, 479]] },
  { name: 'Iowa', code: 'IA', zipPrefixes: [[500, 528]] },
  { name: 'Kansas', code: 'KS', zipPrefixes: [[660, 679]] },
  { name: 'Kentucky', code: 'KY', zipPrefixes: [[400, 427]] },
  { name: 'Louisiana', code: 'LA', zipPrefixes: [[700, 714]] },
  { name: 'Maine', code: 'ME', zipPrefixes: [[39, 49]] },
  { name: 'Maryland', code: 'MD', zipPrefixes: [[206, 219]] },
  { name: 'Massachusetts', code: 'MA', zipPrefixes: [[10, 27]] },
  { name: 'Michigan', code: 'MI', zipPrefixes: [[480, 499]] },
  { name: 'Minnesota', code: 'MN', zipPrefixes: [[550, 567]] },
  { name: 'Mississippi', code: 'MS', zipPrefixes: [[386, 397]] },
  { name: 'Missouri', code: 'MO', zipPrefixes: [[630, 658]] },
  { name: 'Montana', code: 'MT', zipPrefixes: [[590, 599]] },
  { name: 'Nebraska', code: 'NE', zipPrefixes: [[680, 693]] },
  { name: 'Nevada', code: 'NV', zipPrefixes: [[889, 898]] },
  { name: 'New Hampshire', code: 'NH', zipPrefixes: [[30, 38]] },
  { name: 'New Jersey', code: 'NJ', zipPrefixes: [[70, 89]] },
  { name: 'New Mexico', code: 'NM', zipPrefixes: [[870, 884]] },
  { name: 'New York', code: 'NY', zipPrefixes: [[100, 149]] },
  { name: 'North Carolina', code: 'NC', zipPrefixes: [[270, 289]] },
  { name: 'North Dakota', code: 'ND', zipPrefixes: [[580, 588]] },
  { name: 'Ohio', code: 'OH', zipPrefixes: [[430, 459]] },
  { name: 'Oklahoma', code: 'OK', zipPrefixes: [[730, 749]] },
  { name: 'Oregon', code: 'OR', zipPrefixes: [[970, 979]] },
  { name: 'Pennsylvania', code: 'PA', zipPrefixes: [[150, 196]] },
  { name: 'Rhode Island', code: 'RI', zipPrefixes: [[28, 29]] },
  { name: 'South Carolina', code: 'SC', zipPrefixes: [[290, 299]] },
  { name: 'South Dakota', code: 'SD', zipPrefixes: [[570, 577]] },
  { name: 'Tennessee', code: 'TN', zipPrefixes: [[370, 385]] },
  { name: 'Texas', code: 'TX', zipPrefixes: [[750, 799]] },
  { name: 'Utah', code: 'UT', zipPrefixes: [[840, 847]] },
  { name: 'Vermont', code: 'VT', zipPrefixes: [[50, 59]] },
  { name: 'Virginia', code: 'VA', zipPrefixes: [[220, 246]] },
  { name: 'Washington', code: 'WA', zipPrefixes: [[980, 994]] },
  { name: 'West Virginia', code: 'WV', zipPrefixes: [[247, 268]] },
  { name: 'Wisconsin', code: 'WI', zipPrefixes: [[530, 549]] },
  { name: 'Wyoming', code: 'WY', zipPrefixes: [[820, 831]] },
];
