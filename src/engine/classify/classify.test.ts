import { describe, expect, it } from 'vitest';
import { classifySignals, NO_SIGNALS, type Signals } from './classify';
import { formatHintsOf } from './hints';
import { idText, matchLabel, matchName, normalizeLabel } from './dictionary';

const signals = (partial: Partial<Signals>): Signals => ({ ...NO_SIGNALS, ...partial });

describe('normalizeLabel', () => {
  it('folds width and case and strips required markers and brackets', () => {
    expect(normalizeLabel('ＥＭＡＩＬ（必須）')).toBe('email');
    expect(normalizeLabel('First Name *')).toBe('first name');
    expect(normalizeLabel('Phone (optional):')).toBe('phone');
    expect(normalizeLabel('※ Company [required]')).toBe('company');
    expect(normalizeLabel('  Last\n  name  ')).toBe('last name');
  });
});

describe('idText', () => {
  it('splits camelCase, separators and digits into words', () => {
    expect(idText('billingFirstName')).toEqual(['billing', 'first', 'name']);
    expect(idText('user_email-address')).toEqual(['user', 'email', 'address']);
    expect(idText('address2')).toEqual(['address', '2']);
    expect(idText('customer[zip]')).toEqual(['customer', 'zip']);
    expect(idText('DOB')).toEqual(['dob']);
  });
});

describe('matchLabel', () => {
  it.each([
    ['Email', 'email'],
    ['Email address', 'email'],
    ['Confirm email', 'emailConfirm'],
    ['Email (again)', 'emailConfirm'],
    ['Password', 'password'],
    ['Re-enter password', 'passwordConfirm'],
    ['Username', 'username'],
    ['First name', 'givenName'],
    ['Given name', 'givenName'],
    ['Last name', 'familyName'],
    ['Surname', 'familyName'],
    ['Full name', 'fullName'],
    ['Name', 'fullName'],
    ['Company name', 'company'],
    ['Organization', 'company'],
    ['Job title', 'jobTitle'],
    ['Department', 'department'],
    ['ZIP code', 'zip'],
    ['Postal code', 'zip'],
    ['State', 'state'],
    ['City', 'city'],
    ['Street address', 'street'],
    ['Address line 1', 'street'],
    ['Address line 2', 'building'],
    ['Apartment, suite, etc.', 'building'],
    ['Country', 'country'],
    ['Date of birth', 'birthdate'],
    ['Birthday', 'birthdate'],
    ['Age', 'age'],
    ['Gender', 'gender'],
    ['Phone number', 'phone'],
    ['Mobile', 'phone'],
    ['Website', 'url'],
    ['Comments', 'freeText'],
    ['Message', 'freeText'],
  ])('%s → %s', (label, fieldType) => {
    expect(matchLabel(label)?.fieldType).toBe(fieldType);
  });

  it('prefers the most specific entry', () => {
    expect(matchLabel('Confirm email address')?.fieldType).toBe('emailConfirm');
    expect(matchLabel('Company name')?.fieldType).toBe('company');
    expect(matchLabel('Username')?.fieldType).toBe('username');
  });

  it('matches short tokens only as the whole label', () => {
    expect(matchLabel('Age')?.fieldType).toBe('age');
    expect(matchLabel('Usage notes')?.fieldType).toBe('freeText');
    expect(matchLabel('Page title')).toBeUndefined();
    expect(matchLabel('Name')?.fieldType).toBe('fullName');
    expect(matchLabel('Pet name')).toBeUndefined();
    expect(matchLabel('Unit')?.fieldType).toBe('building');
    expect(matchLabel('Unit price')).toBeUndefined();
    expect(matchLabel('Job reference no.')).toBeUndefined();
    expect(matchLabel('Sex')?.fieldType).toBe('gender');
    expect(matchLabel('Tel')?.fieldType).toBe('phone');
    expect(matchLabel('Cell count')).toBeUndefined();
  });

  it('carries the birthdate part for split date fields', () => {
    expect(matchLabel('Birth year')).toEqual({ fieldType: 'birthdate', part: 'year' });
    expect(matchLabel('Month of birth')).toEqual({ fieldType: 'birthdate', part: 'month' });
    expect(matchLabel('Birth day')).toEqual({ fieldType: 'birthdate', part: 'day' });
  });

  it('matches nothing for unrelated text', () => {
    expect(matchLabel('Favourite colour')).toBeUndefined();
    expect(matchLabel('')).toBeUndefined();
  });
});

describe('matchLabel — JA', () => {
  it.each([
    ['氏名', 'fullName'],
    ['お名前', 'fullName'],
    ['お名前（漢字）', 'fullName'],
    ['姓', 'familyName'],
    ['苗字', 'familyName'],
    ['名', 'givenName'],
    ['フリガナ', 'kanaFull'],
    ['ふりがな', 'kanaFull'],
    ['氏名（フリガナ）', 'kanaFull'],
    ['お名前（カナ）', 'kanaFull'],
    ['フリガナ（姓名）', 'kanaFull'],
    ['セイ', 'kanaFamily'],
    ['メイ', 'kanaGiven'],
    ['セイ（全角カナ）', 'kanaFamily'],
    ['めい (ひらがな)', 'kanaGiven'],
    ['姓（フリガナ）', 'kanaFamily'],
    ['フリガナ（名）', 'kanaGiven'],
    ['名（カナ）', 'kanaGiven'],
    ['氏名（ローマ字）', 'romajiName'],
    ['メールアドレス', 'email'],
    ['メールアドレス（確認用）', 'emailConfirm'],
    ['確認用メールアドレス', 'emailConfirm'],
    ['メールアドレス再入力', 'emailConfirm'],
    ['パスワード', 'password'],
    ['パスワード（確認）', 'passwordConfirm'],
    ['ユーザー名', 'username'],
    ['ログインID', 'username'],
    ['郵便番号', 'zip'],
    ['〒', 'zip'],
    ['都道府県', 'prefecture'],
    ['Prefecture', 'prefecture'],
    ['市区町村', 'city'],
    ['町名・番地', 'street'],
    ['住所', 'street'],
    ['建物名・部屋番号', 'building'],
    ['住所（フリガナ）', 'addressKana'],
    ['電話番号', 'phone'],
    ['携帯電話番号', 'phone'],
    ['生年月日', 'birthdate'],
    ['年齢', 'age'],
    ['性別', 'gender'],
    ['会社名', 'company'],
    ['会社名フリガナ', 'companyKana'],
    ['会社名（カナ）', 'companyKana'],
    ['部署名', 'department'],
    ['役職', 'jobTitle'],
    ['ホームページ', 'url'],
    ['備考', 'freeText'],
    ['お問い合わせ内容', 'freeText'],
    ['国', 'country'],
    ['Last name (Kana)', 'kanaFamily'],
    ['First name kana', 'kanaGiven'],
    ['Name (furigana)', 'kanaFull'],
    ['Company name (kana)', 'companyKana'],
  ])('%s → %s', (label, fieldType) => {
    expect(matchLabel(label)?.fieldType).toBe(fieldType);
  });

  it('prefers the most specific entry', () => {
    // 会社名フリガナ > 会社名 > 名
    expect(matchLabel('会社名フリガナ')?.fieldType).toBe('companyKana');
    expect(matchLabel('会社名')?.fieldType).toBe('company');
    expect(matchLabel('名')?.fieldType).toBe('givenName');
    // メール(確認) > メール
    expect(matchLabel('メール(確認)')?.fieldType).toBe('emailConfirm');
    expect(matchLabel('メール')?.fieldType).toBe('email');
    // 氏名 and 姓名 are whole names, not a given or family name.
    expect(matchLabel('氏名')?.fieldType).toBe('fullName');
    expect(matchLabel('姓名')?.fieldType).toBe('fullName');
    expect(matchLabel('姓名（カナ）')?.fieldType).toBe('kanaFull');
  });

  it('ignores required/optional markers, ※ and brackets', () => {
    expect(matchLabel('氏名【必須】')?.fieldType).toBe('fullName');
    expect(matchLabel('※メールアドレス（任意）')?.fieldType).toBe('email');
    expect(matchLabel('セイ *')?.fieldType).toBe('kanaFamily');
  });

  it('reads only romaji or 英字 tied to a name as a romaji name', () => {
    expect(matchLabel('お名前（英字）')?.fieldType).toBe('romajiName');
    expect(matchLabel('ローマ字')?.fieldType).toBe('romajiName');
    expect(matchLabel('ログインID（アルファベット）')?.fieldType).toBe('username');
    expect(matchLabel('英字')).toBeUndefined();
  });

  it('matches the short words 姓/名/セイ/メイ only as a whole word of the label', () => {
    expect(matchLabel('名刺')).toBeUndefined();
    expect(matchLabel('セイフティ')).toBeUndefined();
    expect(matchLabel('メイン')).toBeUndefined();
  });
});

describe('matchName — JA ids', () => {
  it.each([
    ['sei', 'familyName'],
    ['mei', 'givenName'],
    ['sei_kana', 'kanaFamily'],
    ['kanaMei', 'kanaGiven'],
    ['last_name_kana', 'kanaFamily'],
    ['furigana', 'kanaFull'],
    ['name_kana', 'kanaFull'],
    ['company_kana', 'companyKana'],
    ['pref', 'prefecture'],
    ['todofuken', 'prefecture'],
  ])('%s → %s', (id, fieldType) => {
    expect(matchName(id)?.fieldType).toBe(fieldType);
  });

  it('matches sei/mei only as a whole id segment', () => {
    expect(matchName('seisaku')).toBeUndefined();
    expect(matchName('meiru')).toBeUndefined();
  });
});

describe('matchName', () => {
  it('matches phrases in the joined id words', () => {
    expect(matchName('billing_first_name')?.fieldType).toBe('givenName');
    expect(matchName('lastName')?.fieldType).toBe('familyName');
    expect(matchName('address2')?.fieldType).toBe('building');
    expect(matchName('postal_code')?.fieldType).toBe('zip');
  });

  it('matches short tokens as a whole id segment only', () => {
    expect(matchName('fname')?.fieldType).toBe('givenName');
    expect(matchName('user-dob')?.fieldType).toBe('birthdate');
    expect(matchName('age')?.fieldType).toBe('age');
    expect(matchName('page')).toBeUndefined();
    expect(matchName('usage')).toBeUndefined();
  });

  it('matches nothing for opaque ids', () => {
    expect(matchName('field_17')).toBeUndefined();
    expect(matchName('')).toBeUndefined();
  });
});

describe('classifySignals — first signal wins', () => {
  it('autocomplete beats every other signal', () => {
    const c = classifySignals(
      signals({
        autocomplete: 'section-a shipping family-name',
        inputType: 'email',
        labels: ['First name'],
        names: ['phone'],
        placeholder: 'City',
      }),
    );
    expect(c).toMatchObject({ fieldType: 'familyName', decidedBy: 'autocomplete' });
  });

  it('maps split birthdate autocomplete tokens to parts', () => {
    expect(classifySignals(signals({ autocomplete: 'bday-month' }))).toMatchObject({
      fieldType: 'birthdate',
      part: 'month',
      decidedBy: 'autocomplete',
    });
  });

  it('ignores on/off and unknown autocomplete tokens', () => {
    expect(classifySignals(signals({ autocomplete: 'off', labels: ['City'] }))).toMatchObject({
      fieldType: 'city',
      decidedBy: 'label',
    });
    expect(classifySignals(signals({ autocomplete: 'one-time-code' })).decidedBy).toBe('generic');
  });

  it('input type beats label, name and placeholder', () => {
    const c = classifySignals(
      signals({ inputType: 'tel', labels: ['Email'], names: ['email'], placeholder: 'Email' }),
    );
    expect(c).toMatchObject({ fieldType: 'phone', decidedBy: 'type' });
  });

  it('input types that say nothing about meaning fall through', () => {
    const c = classifySignals(signals({ inputType: 'text', labels: ['City'] }));
    expect(c).toMatchObject({ fieldType: 'city', decidedBy: 'label' });
  });

  it('label beats name/id and placeholder; later label sources are tried in order', () => {
    expect(
      classifySignals(signals({ labels: ['Field 3', 'Last name'], names: ['first'] })),
    ).toMatchObject({ fieldType: 'familyName', decidedBy: 'label' });
  });

  it('name/id beats placeholder', () => {
    expect(
      classifySignals(signals({ names: ['', 'company'], placeholder: 'Your email' })),
    ).toMatchObject({ fieldType: 'company', decidedBy: 'name' });
  });

  it('placeholder is the last signal', () => {
    expect(classifySignals(signals({ placeholder: 'you@example.com' }))).toMatchObject({
      fieldType: 'email',
      decidedBy: 'placeholder',
    });
  });

  it('is generic when nothing matches', () => {
    expect(
      classifySignals(signals({ labels: ['Favourite colour'], names: ['fc'], inputType: 'text' })),
    ).toEqual({ fieldType: 'generic', decidedBy: 'generic', formatHints: {} });
  });

  it('collects format hints from labels and placeholder', () => {
    const c = classifySignals(signals({ labels: ['Date of birth'], placeholder: 'MM/DD/YYYY' }));
    expect(c).toEqual({
      fieldType: 'birthdate',
      decidedBy: 'label',
      formatHints: { datePattern: 'mm/dd/yyyy' },
    });
  });
});

describe('formatHintsOf', () => {
  it('reads script, width, hyphen and date-pattern cues', () => {
    expect(formatHintsOf(['フリガナ（全角カタカナ）'])).toEqual({
      script: 'katakana',
      labelScript: 'katakana',
      width: 'full',
    });
    expect(formatHintsOf(['ふりがな（ひらがな）'])).toEqual({
      script: 'hiragana',
      labelScript: 'hiragana',
    });
    expect(formatHintsOf(['電話番号（半角・ハイフンなし）'])).toEqual({
      width: 'half',
      noHyphen: true,
    });
    expect(formatHintsOf(['Phone (no dashes)'])).toEqual({ noHyphen: true });
    expect(formatHintsOf(['Birthday', 'YYYY-MM-DD'])).toEqual({ datePattern: 'yyyy-mm-dd' });
    expect(formatHintsOf(['Name'])).toEqual({});
  });

  it('records the script the label word itself is written in', () => {
    expect(formatHintsOf(['ふりがな'])).toEqual({ labelScript: 'hiragana' });
    expect(formatHintsOf(['よみがな（せい）'])).toEqual({ labelScript: 'hiragana' });
    expect(formatHintsOf(['フリガナ'])).toEqual({ labelScript: 'katakana' });
    expect(formatHintsOf(['セイ'])).toEqual({ labelScript: 'katakana' });
    expect(formatHintsOf(['ﾒｲ'])).toEqual({ labelScript: 'katakana' });
    expect(formatHintsOf(['お名前'])).toEqual({});
  });
});
