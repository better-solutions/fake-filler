import { afterEach, describe, expect, it } from 'vitest';
import { revealField } from './reveal';
import { el, mount } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

describe('revealField', () => {
  it('scrolls the field with the given key into view, focuses and flashes it', () => {
    // Enough line breaks to push the field below the fold.
    const host = mount(`${'<br>'.repeat(300)}<label>Email <input id="email"></label>`);
    const input = el(host, '#email', HTMLInputElement);

    expect(revealField(document, 'email')).toBe(true);

    expect(document.activeElement).toBe(input);
    const rect = input.getBoundingClientRect();
    expect(rect.top).toBeGreaterThanOrEqual(0);
    expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
    expect(input.getAnimations()).toHaveLength(1);
  });

  it('finds a radio group by its key and flashes its first radio', () => {
    const host = mount(`
      <fieldset><legend>Gender</legend>
        <label><input type="radio" name="sex" value="m"> M</label>
        <label><input type="radio" name="sex" value="f"> F</label>
      </fieldset>
    `);
    expect(revealField(document, 'sex')).toBe(true);
    expect(el(host, 'input[value="m"]', HTMLInputElement).getAnimations()).toHaveLength(1);
  });

  it('reports a key that is no longer on the page', () => {
    mount('<input id="email">');
    expect(revealField(document, 'gone')).toBe(false);
  });
});
