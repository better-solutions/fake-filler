// Libraries the date-picker fixture loads that ship no types, typed as far as it uses them.

/** Vite's raw import: the file's text. */
declare module '*?raw' {
  const source: string;
  export default source;
}

declare module 'vanillajs-datepicker' {
  export class Datepicker {
    constructor(element: HTMLInputElement, options?: { format?: string });
    getDate(): Date | undefined;
    destroy(): void;
  }
}
