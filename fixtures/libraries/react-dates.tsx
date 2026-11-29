import { DatePicker as MuiDatePicker } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DatePicker as AntDatePicker, Form } from 'antd';
import type { Dayjs } from 'dayjs';
import { useState } from 'react';
import ReactDatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

/**
 * React date widgets: antd DatePicker and MUI X DatePicker, each in its
 * default format and day-first, and react-datepicker, plain and with a
 * day-first placeholder. `#react-dates-state` shows each widget's state as
 * `YYYY-MM-DD` (or null).
 */

function isoOfDayjs(value: Dayjs | null): string | null {
  return value?.isValid() === true ? value.format('YYYY-MM-DD') : null;
}

function isoOfDate(value: Date | null): string | null {
  if (value === null) return null;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${String(value.getFullYear())}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

function ReactDates() {
  const [antd, setAntd] = useState<Dayjs | null>(null);
  const [antdDmy, setAntdDmy] = useState<Dayjs | null>(null);
  const [mui, setMui] = useState<Dayjs | null>(null);
  const [muiDmy, setMuiDmy] = useState<Dayjs | null>(null);
  const [rdp, setRdp] = useState<Date | null>(null);
  const [rdpDmy, setRdpDmy] = useState<Date | null>(null);
  const [submits, setSubmits] = useState(0);
  return (
    <form
      id="react-dates"
      onSubmit={(e) => {
        e.preventDefault();
        setSubmits((n) => n + 1);
      }}
    >
      <Form.Item label="antd date">
        <AntDatePicker id="antdDate" value={antd} onChange={setAntd} />
      </Form.Item>
      <Form.Item label="antd day first">
        <AntDatePicker id="antdDmy" format="DD/MM/YYYY" value={antdDmy} onChange={setAntdDmy} />
      </Form.Item>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <MuiDatePicker label="MUI date" name="muiDate" value={mui} onChange={setMui} />
        <MuiDatePicker
          label="MUI day first"
          name="muiDmy"
          format="DD/MM/YYYY"
          value={muiDmy}
          onChange={setMuiDmy}
        />
      </LocalizationProvider>
      <label htmlFor="rdp">react-datepicker date</label>
      <ReactDatePicker id="rdp" name="rdp" selected={rdp} onChange={setRdp} />
      <label htmlFor="rdpDmy">react-datepicker day first</label>
      <ReactDatePicker
        id="rdpDmy"
        name="rdpDmy"
        dateFormat="dd/MM/yyyy"
        placeholderText="dd/mm/yyyy"
        selected={rdpDmy}
        onChange={setRdpDmy}
      />
      <button type="submit">Submit</button>
      <pre id="react-dates-state">
        {JSON.stringify({
          antd: isoOfDayjs(antd),
          antdDmy: isoOfDayjs(antdDmy),
          mui: isoOfDayjs(mui),
          muiDmy: isoOfDayjs(muiDmy),
          rdp: isoOfDate(rdp),
          rdpDmy: isoOfDate(rdpDmy),
          submits,
        })}
      </pre>
    </form>
  );
}

/** Render the React date widgets into `container`; returns an unmount. */
export function mountReactDates(container: HTMLElement): () => void {
  const root = createRoot(container);
  flushSync(() => {
    root.render(<ReactDates />);
  });
  return () => {
    root.unmount();
  };
}
