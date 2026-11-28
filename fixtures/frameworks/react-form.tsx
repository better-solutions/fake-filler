import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

interface Values {
  name: string;
  age: string;
  born: string;
  bio: string;
  agree: boolean;
  plan: string;
  country: string;
  tags: string[];
}

function ReactForm() {
  const [submits, setSubmits] = useState(0);
  const { register, watch, handleSubmit } = useForm<Values>({
    defaultValues: {
      name: '',
      age: '',
      born: '',
      bio: '',
      agree: false,
      plan: '',
      country: '',
      tags: ['b'],
    },
  });
  const values = watch();
  return (
    <form
      id="react-form"
      onSubmit={(event) => {
        void handleSubmit(() => {
          setSubmits((n) => n + 1);
        })(event);
      }}
    >
      <label>
        Name <input {...register('name')} />
      </label>
      <label>
        Age <input type="number" {...register('age')} />
      </label>
      <label>
        Born <input type="date" {...register('born')} />
      </label>
      <label>
        Bio <textarea {...register('bio')} />
      </label>
      <label>
        <input type="checkbox" {...register('agree')} /> Agree
      </label>
      <fieldset>
        <legend>Plan</legend>
        <label>
          <input type="radio" value="basic" {...register('plan')} /> Basic
        </label>
        <label>
          <input type="radio" value="pro" {...register('plan')} /> Pro
        </label>
      </fieldset>
      <label>
        Country{' '}
        <select {...register('country')}>
          <option value="">--</option>
          <option value="US">United States</option>
          <option value="JP">Japan</option>
        </select>
      </label>
      <label>
        Tags{' '}
        <select multiple {...register('tags')}>
          <option value="a">A</option>
          <option value="b">B</option>
          <option value="c">C</option>
        </select>
      </label>
      <button type="submit">Submit</button>
      <pre id="state">{JSON.stringify({ ...values, submits })}</pre>
    </form>
  );
}

/** Render the React + react-hook-form fixture into `container`; returns an unmount. */
export function mountReactForm(container: HTMLElement): () => void {
  const root = createRoot(container);
  // Render synchronously so the form exists when the caller fills it.
  flushSync(() => {
    root.render(<ReactForm />);
  });
  return () => {
    root.unmount();
  };
}
