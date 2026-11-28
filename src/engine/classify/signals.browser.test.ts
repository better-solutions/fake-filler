import { afterEach, describe, expect, it } from 'vitest';
import { detectFields } from '../detect';
import { el, mount } from '../test-support';
import { classifyElement, labelOf, labelSources } from './signals';

afterEach(() => {
  document.body.replaceChildren();
});

const input = (host: HTMLElement, selector = 'input'): HTMLInputElement =>
  el(host, selector, HTMLInputElement);

describe('labelSources', () => {
  it('reads <label for>, a wrapping <label>, aria-label and aria-labelledby in that order', () => {
    const host = mount(`
      <span id="hint">Contact email</span>
      <label for="a">Email</label>
      <label>Work <input id="a" aria-label="Mail" aria-labelledby="hint"></label>
    `);
    expect(labelSources(input(host))).toEqual(['Email', 'Work', 'Mail', 'Contact email']);
  });

  it('reads nearby text before an unlabelled control', () => {
    const host = mount(`<div>Company: <input id="c"></div>`);
    expect(labelSources(input(host))).toEqual(['Company:']);
  });

  it('never reads an HTML comment as a label', () => {
    const host = mount(
      `<table><tr><th>City</th><!-- note --><td><!-- x --><input></td></tr></table>`,
    );
    expect(labelOf(input(host))).toBe('City');
  });

  it('climbs out of a wrapper holding only this control', () => {
    const host = mount(`<div><span>City</span><div><span class="wrap"><input></span></div></div>`);
    expect(labelOf(input(host))).toBe('City');
  });

  it('reads the table cell to the left', () => {
    const host = mount(`
      <table><tbody>
        <tr><th>Phone</th><td><input id="p"></td></tr>
        <tr><td><input id="first-cell"></td></tr>
      </tbody></table>
    `);
    expect(labelOf(input(host, '#p'))).toBe('Phone');
    // Never borrows text from the row above.
    expect(labelOf(input(host, '#first-cell'))).toBe('');
  });

  it('reads the <dt> of a <dd>', () => {
    const host = mount(`<dl><dt>ZIP code</dt><dd><input></dd></dl>`);
    expect(labelOf(input(host))).toBe('ZIP code');
  });

  it('does not take text that belongs to a neighbouring control', () => {
    const host = mount(`<p>Name <input id="a"> <input id="b"></p>`);
    expect(labelOf(input(host, '#a'))).toBe('Name');
    expect(labelOf(input(host, '#b'))).toBe('');
  });

  it('skips script and style siblings', () => {
    const host = mount(`<div>Age<script>void 0</script><style></style><input></div>`);
    expect(labelOf(input(host))).toBe('Age');
  });
});

describe('classifyElement — signal priority and decidedBy', () => {
  it('autocomplete wins over type, label, name and placeholder', () => {
    const host = mount(`
      <label>Email <input type="email" name="email" placeholder="Email" autocomplete="family-name"></label>
    `);
    expect(classifyElement(input(host))).toMatchObject({
      fieldType: 'familyName',
      decidedBy: 'autocomplete',
    });
  });

  it('input type wins over label, name and placeholder', () => {
    const host = mount(
      `<label>Contact <input type="tel" name="email" placeholder="Email"></label>`,
    );
    expect(classifyElement(input(host))).toMatchObject({ fieldType: 'phone', decidedBy: 'type' });
  });

  it('label wins over name and placeholder', () => {
    const host = mount(`<label>City <input name="zip" placeholder="Country"></label>`);
    expect(classifyElement(input(host))).toMatchObject({ fieldType: 'city', decidedBy: 'label' });
  });

  it('every label source counts as label: aria-label, labelledby, nearby text, table cell', () => {
    const host = mount(`
      <input id="a" aria-label="Last name">
      <span id="lb">Job title</span><input id="b" aria-labelledby="lb">
      <div>Website <input id="c"></div>
      <table><tr><td>Department</td><td><input id="d"></td></tr></table>
    `);
    const decided = ['#a', '#b', '#c', '#d'].map((id) => {
      const { fieldType, decidedBy } = classifyElement(input(host, id));
      return [fieldType, decidedBy];
    });
    expect(decided).toEqual([
      ['familyName', 'label'],
      ['jobTitle', 'label'],
      ['url', 'label'],
      ['department', 'label'],
    ]);
  });

  it('name/id wins over placeholder when no label matches', () => {
    const host = mount(`<input id="shipping_postal_code" placeholder="Email">`);
    expect(classifyElement(input(host))).toMatchObject({ fieldType: 'zip', decidedBy: 'name' });
  });

  it('falls back to the placeholder', () => {
    const host = mount(`<input id="f7" placeholder="Your company">`);
    expect(classifyElement(input(host))).toMatchObject({
      fieldType: 'company',
      decidedBy: 'placeholder',
    });
  });

  it('is generic when nothing matches', () => {
    const host = mount(`<label>Favourite colour <input id="f8"></label>`);
    expect(classifyElement(input(host))).toEqual({
      fieldType: 'generic',
      decidedBy: 'generic',
      formatHints: {},
    });
  });

  it('records a date pattern hint from the placeholder', () => {
    const host = mount(`<label>Date of birth <input placeholder="MM/DD/YYYY"></label>`);
    expect(classifyElement(input(host))).toEqual({
      fieldType: 'birthdate',
      decidedBy: 'label',
      formatHints: { datePattern: 'mm/dd/yyyy' },
    });
  });

  it('classifies selects by label', () => {
    const host = mount(`<label>State <select><option>CA</option></select></label>`);
    expect(classifyElement(el(host, 'select', HTMLSelectElement))).toMatchObject({
      fieldType: 'state',
      decidedBy: 'label',
    });
  });
});

describe('detectFields — classification per field', () => {
  it('classifies a radio group by its legend, not by its options', () => {
    mount(`
      <fieldset><legend>Preferred contact</legend>
        <label><input type="radio" name="via" value="e"> Email</label>
        <label><input type="radio" name="via" value="p"> Phone</label>
      </fieldset>
      <fieldset><legend>Sex</legend>
        <label><input type="radio" name="sex" value="m"> Male</label>
      </fieldset>
    `);
    expect(detectFields(document).map((f) => f.classification.fieldType)).toEqual([
      'generic',
      'gender',
    ]);
  });

  it('never classifies a checkbox', () => {
    mount(`<label><input type="checkbox" name="email"> Email me</label>`);
    expect(detectFields(document)[0]?.classification).toEqual({
      fieldType: 'generic',
      decidedBy: 'generic',
      formatHints: {},
    });
  });

  it('classifies a generic ARIA combobox by its label', () => {
    mount(`<label for="cb">Country</label><div id="cb" role="combobox" tabindex="0"></div>`);
    expect(detectFields(document)[0]?.classification).toMatchObject({
      fieldType: 'country',
      decidedBy: 'label',
    });
  });
});
