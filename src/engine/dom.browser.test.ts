import { afterEach, describe, expect, it } from 'vitest';
import { commitWithEnter } from './dom';
import { el, mount } from './test-support';

afterEach(() => {
  document.body.replaceChildren();
});

describe('commitWithEnter', () => {
  it('lets the widget see Enter but never lets its form submit', () => {
    const host = mount('<form id="f"><input id="date"></form>');
    const form = el(host, '#f', HTMLFormElement);
    const input = el(host, '#date', HTMLInputElement);
    let committed = 0;
    let submits = 0;
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      committed++;
      // What a page (or the browser's implicit submission) does on Enter.
      form.requestSubmit();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submits++;
    });

    commitWithEnter(input);

    expect(committed).toBe(1);
    expect(submits).toBe(0);
    // Submission works again once the key press is over.
    form.requestSubmit();
    expect(submits).toBe(1);
  });
});
