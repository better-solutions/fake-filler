import { afterEach, describe, expect, it } from 'vitest';
import type { PersonRecord } from '../shared/record';
import { TEST_JA_RECORD, TEST_RECORD } from '../shared/test-record';
import { classifyFrame, fillFrame } from './fill-frame';
import { el, first, mount } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

const fillWith = (record: PersonRecord = TEST_JA_RECORD) =>
  fillFrame(document, { record, pick: first });

/** `[key, fieldType, part, value]` per field. */
async function filled(record?: PersonRecord): Promise<unknown[][]> {
  const results = await fillWith(record);
  return results.map((r) => [r.key, r.fieldType, r.part, r.value]);
}

const value = (host: HTMLElement, selector: string): string =>
  el(host, selector, HTMLElement).matches('select')
    ? el(host, selector, HTMLSelectElement).value
    : el(host, selector, HTMLInputElement).value;

function numberOptions(from: number, to: number, unit = ''): string {
  const options = ['<option value="">--</option>'];
  for (let n = from; n <= to; n++)
    options.push(`<option value="${String(n)}">${String(n)}${unit}</option>`);
  return options.join('');
}

describe('split groups — zip and phone', () => {
  it('splits a 〒 zip 3+4 into its two parts and reports both as zip', async () => {
    const host = mount(`
      <table><tr>
        <th>郵便番号</th>
        <td>〒 <input name="zip1" maxlength="3"> - <input name="zip2" maxlength="4"></td>
      </tr></table>
    `);

    const results = await fillWith();

    expect(value(host, '[name=zip1]')).toBe('100');
    expect(value(host, '[name=zip2]')).toBe('0005');
    expect(results.map((r) => [r.fieldType, r.part, r.outcome])).toEqual([
      ['zip', { index: 0, of: 2 }, 'filled'],
      ['zip', { index: 1, of: 2 }, 'filled'],
    ]);
    // The second part is reported under the group's label, not the hyphen before it.
    expect(results[1]?.label).toBe(results[0]?.label);
  });

  it('makes a split zip a JA-only field', () => {
    mount(`<div><label for="z">郵便番号</label><input id="z"><span>-</span><input id="z2"></div>`);
    expect(classifyFrame(document)).toEqual([
      { fieldType: 'zip', part: { index: 0, of: 2 } },
      { fieldType: 'zip', part: { index: 1, of: 2 } },
    ]);
  });

  it('leaves a US ZIP+4 (5/4) ungrouped', async () => {
    mount(
      `<p><label>ZIP <input name="zip" maxlength="5"></label> - <input name="plus4" maxlength="4"></p>`,
    );
    expect(classifyFrame(document)).toEqual([{ fieldType: 'zip' }, { fieldType: 'generic' }]);
    expect((await filled(TEST_RECORD))[0]).toEqual(['zip', 'zip', undefined, '94107']);
  });

  it('fills a 3-part mobile under a 携帯 label', async () => {
    mount(`
      <fieldset><legend>携帯電話番号</legend>
        <input name="t1" type="tel">-<input name="t2" type="tel">-<input name="t3" type="tel">
      </fieldset>
    `);
    expect(await filled()).toEqual([
      ['t1', 'phone', { index: 0, of: 3 }, '090'],
      ['t2', 'phone', { index: 1, of: 3 }, '1234'],
      ['t3', 'phone', { index: 2, of: 3 }, '5678'],
    ]);
  });

  it('fills the landline under a 自宅 label', async () => {
    mount(`
      <dl><dt>自宅電話</dt>
        <dd><input name="h1">-<input name="h2">-<input name="h3"></dd>
      </dl>
    `);
    expect((await filled()).map((row) => row[3])).toEqual(['03', '3123', '4567']);
  });

  it('takes the landline hint from the group label even when the parts are typed tel', async () => {
    mount(`
      <table><tr><th>自宅電話番号</th>
        <td><input name="h1" type="tel">-<input name="h2" type="tel">-<input name="h3" type="tel"></td>
      </tr></table>
    `);
    expect((await filled()).map((row) => row[3])).toEqual(['03', '3123', '4567']);
  });

  it('fills the landline when the parts are too short for a mobile (2/4/4)', async () => {
    mount(`
      <table><tr><td>電話番号</td>
        <td><input name="p1" maxlength="2">-<input name="p2" maxlength="4">-<input name="p3" maxlength="4"></td>
      </tr></table>
    `);
    expect((await filled()).map((row) => row[3])).toEqual(['03', '3123', '4567']);
  });

  it('fills the mobile when the parts fit it (3/4/4)', async () => {
    mount(`
      <table><tr><td>電話番号</td>
        <td><input name="p1" maxlength="3">-<input name="p2" maxlength="4">-<input name="p3" maxlength="4"></td>
      </tr></table>
    `);
    expect((await filled()).map((row) => row[3])).toEqual(['090', '1234', '5678']);
  });

  it('leaves a run ungrouped when the maxlengths deny the shape', () => {
    mount(`
      <table><tr><td>電話番号</td>
        <td><input name="p1" maxlength="20">-<input name="p2" maxlength="20">-<input name="p3" maxlength="20"></td>
      </tr></table>
    `);
    expect(classifyFrame(document).map((f) => f.part)).toEqual([undefined, undefined, undefined]);
  });

  it('never groups fields that have labels of their own', async () => {
    mount(`
      <div>
        <label for="tel">Phone</label><input id="tel" type="tel">
        <label for="fax">Mobile</label><input id="fax" type="tel">
      </div>
    `);
    expect((await filled()).map((row) => [row[2], row[3]])).toEqual([
      [undefined, '090-1234-5678'],
      [undefined, '090-1234-5678'],
    ]);
  });

  it('never groups across a field that is not a member', async () => {
    mount(`
      <div>
        <span>電話番号</span><input name="a">-<input name="b">
        <select name="pref"><option>東京都</option></select>
        -<input name="c">
      </div>
    `);
    expect((await filled()).map((row) => row[2])).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('split groups — names', () => {
  it('splits 氏名 into 姓 and 名 in DOM order', async () => {
    mount(`
      <table><tr><th>氏名</th>
        <td><input name="name1"> <input name="name2"></td>
      </tr></table>
    `);
    expect(await filled()).toEqual([
      ['name1', 'fullName', { index: 0, of: 2 }, '佐藤'],
      ['name2', 'fullName', { index: 1, of: 2 }, '優太'],
    ]);
  });

  it('splits an EN name as given, then family', async () => {
    mount(`<p><label for="n">Name</label><input id="n"><input id="n2"></p>`);
    expect((await filled(TEST_RECORD)).map((row) => row[3])).toEqual(['Jane', 'Doe']);
  });

  it('follows a member that says which part it is, whatever its position', async () => {
    mount(`
      <table><tr><th>氏名</th>
        <td><input name="a" placeholder="名"> <input name="b" placeholder="姓"></td>
      </tr></table>
    `);
    expect(await filled()).toEqual([
      ['a', 'givenName', undefined, '優太'],
      ['b', 'familyName', undefined, '佐藤'],
    ]);
  });

  it('splits フリガナ into セイ and メイ, honouring the group label hint', async () => {
    mount(`
      <table><tr><th>氏名ふりがな（ひらがな）</th>
        <td><input name="k1"> <input name="k2"></td>
      </tr></table>
    `);
    expect((await filled()).map((row) => [row[1], row[3]])).toEqual([
      ['kanaFull', 'さとう'],
      ['kanaFull', 'ゆうた'],
    ]);
  });
});

describe('split groups — Y/M/D', () => {
  it('fills year/month/day selects with 年/月/日 units by option text or value', async () => {
    const host = mount(`
      <table><tr><th>生年月日</th>
        <td>
          <select name="y">${numberOptions(1950, 2010, '年')}</select>
          <select name="m">${numberOptions(1, 12, '月')}</select>
          <select name="d">${numberOptions(1, 31, '日')}</select>
        </td>
      </tr></table>
    `);

    const results = await fillWith();

    expect(results.map((r) => [r.fieldType, r.part, r.outcome, r.value])).toEqual([
      ['birthdate', 'year', 'filled', '1990年'],
      ['birthdate', 'month', 'filled', '4月'],
      ['birthdate', 'day', 'filled', '5日'],
    ]);
    expect([value(host, '[name=y]'), value(host, '[name=m]'), value(host, '[name=d]')]).toEqual([
      '1990',
      '4',
      '5',
    ]);
  });

  it('matches zero-padded options numerically, never a longer number', async () => {
    const padded = (to: number): string =>
      Array.from({ length: to }, (_, i) => {
        const n = String(i + 1).padStart(2, '0');
        return `<option value="${n}">${n}</option>`;
      }).join('');
    const host = mount(`
      <div><label for="y">Birthday</label>
        <select id="y">${numberOptions(1950, 2010)}</select>/<select id="m">${padded(12)}</select>/<select id="d">${padded(31)}</select>
      </div>
    `);
    await fillWith({ ...TEST_RECORD, birthdate: '1990-01-01' });
    expect([value(host, '#y'), value(host, '#m'), value(host, '#d')]).toEqual(['1990', '01', '01']);
  });

  it('reads US order M/D/Y from the parts: the 4-character one is the year', async () => {
    const host = mount(`
      <p><span>Date of birth</span>
        <input name="mm" maxlength="2"> / <input name="dd" maxlength="2"> / <input name="yyyy" maxlength="4">
      </p>
    `);
    const results = await fillWith(TEST_RECORD);
    expect(results.map((r) => r.part)).toEqual(['month', 'day', 'year']);
    expect([
      value(host, '[name=mm]'),
      value(host, '[name=dd]'),
      value(host, '[name=yyyy]'),
    ]).toEqual(['4', '5', '1990']);
  });

  it('reads the unit written after each text input', async () => {
    const host = mount(`
      <dl><dt>生年月日</dt>
        <dd><input name="a" size="2">月 <input name="b" size="2">日 <input name="c" size="4">年</dd>
      </dl>
    `);
    await fillWith();
    expect([value(host, '[name=a]'), value(host, '[name=b]'), value(host, '[name=c]')]).toEqual([
      '4',
      '5',
      '1990',
    ]);
  });
});

describe('option tables', () => {
  it('picks the prefecture by name without its suffix, by romaji or by JIS code', async () => {
    const host = mount(`
      <label>都道府県 <select name="short"><option value="">--</option><option>北海道</option><option>東京</option></select></label>
      <label>Prefecture <select name="romaji"><option value="osaka">Osaka-fu</option><option value="tokyo">Tokyo-to</option></select></label>
      <label>都道府県（コード） <select name="code"><option value="01">01</option><option value="13">13</option></select></label>
    `);

    const results = await fillWith();

    expect([
      value(host, '[name=short]'),
      value(host, '[name=romaji]'),
      value(host, '[name=code]'),
    ]).toEqual(['東京', 'tokyo', '13']);
    expect(results.every((r) => r.outcome === 'filled')).toBe(true);
  });

  it('picks the country by its English name or ISO code', async () => {
    const host = mount(`
      <label>Country <select name="c1"><option value="US">United States</option><option value="JP">Japan</option></select></label>
      <label>国 <select name="c2"><option value="JPN">JPN</option><option value="USA">USA</option></select></label>
    `);
    await fillWith();
    expect([value(host, '[name=c1]'), value(host, '[name=c2]')]).toEqual(['JP', 'JPN']);
    await fillWith(TEST_RECORD);
    expect([value(host, '[name=c1]'), value(host, '[name=c2]')]).toEqual(['US', 'USA']);
  });

  it('picks the gender through the synonym table, by text or by value', async () => {
    const host = mount(`
      <label>性別 <select name="g1"><option value="0">その他</option><option value="1">男</option><option value="2">女</option></select></label>
      <label>Gender <select name="g2"><option value="">--</option><option value="F">F</option><option value="M">M</option></select></label>
      <fieldset><legend>性別</legend>
        <label><input type="radio" name="g3" value="2">female</label>
        <label><input type="radio" name="g3" value="1">male</label>
      </fieldset>
    `);
    await fillWith();
    expect([value(host, '[name=g1]'), value(host, '[name=g2]')]).toEqual(['1', 'M']);
    expect(el(host, '[name=g3][value="1"]', HTMLInputElement).checked).toBe(true);
  });

  it('falls back to a random option, never その他, and reports it adjusted', async () => {
    const host = mount(`
      <label>性別 <select name="g"><option value="x">その他</option><option value="a">A</option><option value="b">B</option></select></label>
      <label>都道府県 <select name="p"><option value="a">Narnia</option></select></label>
    `);

    const results = await fillWith();

    expect(value(host, '[name=g]')).toBe('a');
    expect(results.map((r) => [r.fieldType, r.outcome])).toEqual([
      ['gender', 'adjusted'],
      ['prefecture', 'adjusted'],
    ]);
  });
});

describe('sibling-aware address lines', () => {
  it('puts the prefecture into 住所 only when there is no 都道府県 field', async () => {
    const host = mount(`
      <form id="a">
        <label>郵便番号 <input name="zip"></label>
        <label>住所 <input name="addr"></label>
      </form>
      <form id="b">
        <label>都道府県 <select name="pref"><option>東京都</option></select></label>
        <label>住所 <input name="addr"></label>
        <label>建物名 <input name="bldg"></label>
      </form>
    `);
    await fillWith();
    expect(value(host, '#a [name=addr]')).toBe('東京都千代田区丸の内1丁目2-3　サンハイツ 203');
    expect(value(host, '#b [name=addr]')).toBe('千代田区丸の内1丁目2-3');
  });
});
