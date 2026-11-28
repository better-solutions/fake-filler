// JIT-compiled, zoneless; decorators are applied as plain calls so no decorator
// transform is needed.
import '@angular/compiler';
import { JsonPipe } from '@angular/common';
import {
  ApplicationRef,
  Component,
  computed,
  inject,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';

const AngularForm = Component({
  selector: 'ng-fixture-form',
  imports: [ReactiveFormsModule, JsonPipe],
  template: `
    <form id="ng-form" [formGroup]="form" (ngSubmit)="submits.set(submits() + 1)">
      <label>Name <input formControlName="name" name="name" /></label>
      <label>Phone (on blur) <input formControlName="tel" name="tel" /></label>
      <label>Age <input type="number" formControlName="age" name="age" /></label>
      <label>Born <input type="date" formControlName="born" name="born" /></label>
      <label>Bio <textarea formControlName="bio" name="bio"></textarea></label>
      <label><input type="checkbox" formControlName="agree" name="agree" /> Agree</label>
      <fieldset>
        <legend>Plan</legend>
        <label><input type="radio" formControlName="plan" name="plan" value="basic" /> Basic</label>
        <label><input type="radio" formControlName="plan" name="plan" value="pro" /> Pro</label>
      </fieldset>
      <label>Country
        <select formControlName="country" name="country">
          <option value="">--</option><option value="US">United States</option><option value="JP">Japan</option>
        </select>
      </label>
      <button type="submit">Submit</button>
      <pre id="state">{{ state() | json }}</pre>
    </form>`,
})(
  class {
    private readonly fb = inject(FormBuilder);
    readonly submits = signal(0);
    readonly form = this.fb.group({
      name: [''],
      tel: this.fb.control('', { updateOn: 'blur' }),
      age: this.fb.control<number | null>(null),
      born: [''],
      bio: [''],
      agree: [false],
      plan: [''],
      country: [''],
    });
    private readonly value = signal(this.form.getRawValue());
    readonly state = computed(() => ({ ...this.value(), submits: this.submits() }));

    constructor() {
      this.form.valueChanges.subscribe(() => {
        this.value.set(this.form.getRawValue());
      });
    }
  },
);

/** Bootstrap the Angular reactive-forms fixture into `container`; resolves to an unmount. */
export async function mountAngularForm(container: HTMLElement): Promise<() => void> {
  const host = document.createElement('ng-fixture-form');
  container.append(host);
  const app: ApplicationRef = await bootstrapApplication(AngularForm, {
    providers: [provideZonelessChangeDetection()],
  });
  return () => {
    app.destroy();
  };
}
