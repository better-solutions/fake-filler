import {
  Autocomplete,
  FormControl,
  InputLabel,
  MenuItem,
  Rating,
  Select,
  TextField,
} from '@mui/material';
import { Cascader, Form, Select as AntSelect } from 'antd';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

export const PLANS = [
  { value: 'basic', label: 'Basic' },
  { value: 'pro', label: 'Pro' },
  { value: 'ent', label: 'Enterprise' },
];
export const PREFECTURES = [
  '北海道',
  '青森県',
  '岩手県',
  '宮城県',
  '秋田県',
  '山形県',
  '福島県',
  '茨城県',
  '栃木県',
  '群馬県',
  '埼玉県',
  '千葉県',
  '東京都',
  '神奈川県',
  '新潟県',
  '富山県',
  '石川県',
  '福井県',
  '山梨県',
  '長野県',
  '岐阜県',
  '静岡県',
  '愛知県',
  '三重県',
  '滋賀県',
  '京都府',
  '大阪府',
  '兵庫県',
  '奈良県',
  '和歌山県',
  '鳥取県',
  '島根県',
  '岡山県',
  '広島県',
  '山口県',
  '徳島県',
  '香川県',
  '愛媛県',
  '高知県',
  '福岡県',
  '佐賀県',
  '長崎県',
  '熊本県',
  '大分県',
  '宮崎県',
  '鹿児島県',
  '沖縄県',
];
const planLabels = PLANS.map((p) => p.label);

function MuiWidgets() {
  const [plan, setPlan] = useState('');
  const [tags, setTags] = useState<string[]>(['basic', 'ent']);
  const [city, setCity] = useState<string | null>(null);
  const [cities, setCities] = useState<string[]>(['Basic']);
  return (
    <form id="mui">
      <FormControl>
        <InputLabel id="mui-plan-label">MUI plan</InputLabel>
        <Select
          labelId="mui-plan-label"
          label="MUI plan"
          name="muiPlan"
          value={plan}
          onChange={(e) => {
            setPlan(e.target.value);
          }}
        >
          {PLANS.map((p) => (
            <MenuItem key={p.value} value={p.value}>
              {p.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <FormControl>
        <InputLabel id="mui-tags-label">MUI tags</InputLabel>
        <Select
          labelId="mui-tags-label"
          label="MUI tags"
          name="muiTags"
          multiple
          value={tags}
          onChange={(e) => {
            const v = e.target.value;
            setTags(typeof v === 'string' ? v.split(',') : v);
          }}
        >
          {PLANS.map((p) => (
            <MenuItem key={p.value} value={p.value}>
              {p.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
      <Autocomplete
        id="mui-auto"
        options={planLabels}
        value={city}
        onChange={(_e, v) => {
          setCity(v);
        }}
        renderInput={(params) => <TextField {...params} label="MUI autocomplete" />}
      />
      <Autocomplete
        id="mui-auto-multi"
        multiple
        options={planLabels}
        value={cities}
        onChange={(_e, v) => {
          setCities(v);
        }}
        renderInput={(params) => <TextField {...params} label="MUI autocomplete multi" />}
      />
      <Rating name="muiRating" />
      <pre id="mui-state">{JSON.stringify({ plan, tags, city, cities })}</pre>
    </form>
  );
}

function AntdWidgets() {
  const [plan, setPlan] = useState<string>();
  const [tags, setTags] = useState<string[]>(['basic']);
  const [pref, setPref] = useState<string>();
  const [prefList, setPrefList] = useState<string>();
  const [place, setPlace] = useState<string[]>();
  return (
    <Form id="antd">
      <Form.Item label="antd plan">
        <AntSelect id="antdPlan" className="w-64" options={PLANS} value={plan} onChange={setPlan} />
      </Form.Item>
      <Form.Item label="antd tags">
        <AntSelect
          id="antdTags"
          mode="multiple"
          className="w-64"
          options={PLANS}
          value={tags}
          onChange={setTags}
        />
      </Form.Item>
      <Form.Item label="antd prefecture">
        <AntSelect
          id="antdPref"
          showSearch
          className="w-64"
          options={PREFECTURES.map((p) => ({ value: p, label: p }))}
          value={pref}
          onChange={setPref}
        />
      </Form.Item>
      <Form.Item label="antd prefecture list">
        <AntSelect
          id="antdPrefList"
          className="w-64"
          options={PREFECTURES.map((p) => ({ value: p, label: p }))}
          value={prefList}
          onChange={setPrefList}
        />
      </Form.Item>
      <Form.Item label="antd place">
        <Cascader
          id="antdPlace"
          options={[
            { value: 'jp', label: 'Japan', children: [{ value: 'tokyo', label: 'Tokyo' }] },
          ]}
          onChange={(v) => {
            setPlace(v.map(String));
          }}
        />
      </Form.Item>
      <pre id="antd-state">
        {JSON.stringify({
          plan: plan ?? null,
          tags,
          pref: pref ?? null,
          prefList: prefList ?? null,
          place: place ?? null,
        })}
      </pre>
    </Form>
  );
}

/** Render MUI and antd select-like widgets into `container`; returns an unmount. */
export function mountReactWidgets(container: HTMLElement): () => void {
  const root = createRoot(container);
  flushSync(() => {
    root.render(
      <>
        <MuiWidgets />
        <AntdWidgets />
      </>,
    );
  });
  return () => {
    root.unmount();
  };
}
