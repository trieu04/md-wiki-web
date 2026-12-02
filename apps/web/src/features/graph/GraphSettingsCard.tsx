import { useEffect, useId, useState } from 'react';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Switch } from '../../ui/Switch';
import {
  DEFAULT_GRAPH_SETTINGS,
  GRAPH_SETTINGS_KEY,
  GRAPH_SLIDERS,
  parseGraphSettings,
  type GraphSettings,
} from './model';

function readStored() {
  try {
    return parseGraphSettings(window.localStorage.getItem(GRAPH_SETTINGS_KEY));
  } catch {
    return DEFAULT_GRAPH_SETTINGS;
  }
}

/** Graph settings kept in localStorage across visits (D-258). */
export function useGraphSettings() {
  const [settings, setSettings] = useState<GraphSettings>(readStored);
  useEffect(() => {
    try {
      window.localStorage.setItem(GRAPH_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Storage full or blocked: the settings still apply for this visit.
    }
  }, [settings]);
  return [settings, setSettings] as const;
}

type Slider = keyof typeof GRAPH_SLIDERS;

function SliderRow({
  name,
  value,
  onChange,
}: {
  name: Slider;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const { label, min, max, step } = GRAPH_SLIDERS[name];
  const decimals = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  return (
    <div className="flex flex-col gap-2px py-4px">
      <label htmlFor={id} className="flex justify-between text-13 leading-control">
        <span>{label}</span>
        <span className="text-12 text-muted">{value.toFixed(decimals)}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
        className="w-full accent-accent"
      />
    </div>
  );
}

const sectionTitle = 'pt-8px pb-2px text-12 font-semibold text-muted';

/** Filters, display and forces for the Graph screen, in the style of a notes-app graph view. */
export function GraphSettingsCard({
  settings,
  onChange,
}: {
  settings: GraphSettings;
  onChange: (settings: GraphSettings) => void;
}) {
  const set = <K extends keyof GraphSettings>(key: K, value: GraphSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };
  const slider = (name: Slider) => (
    <SliderRow
      key={name}
      name={name}
      value={settings[name]}
      onChange={(value) => {
        set(name, value);
      }}
    />
  );
  const reset = (
    <Button
      variant="link"
      onClick={() => {
        onChange(DEFAULT_GRAPH_SETTINGS);
      }}
    >
      Reset
    </Button>
  );
  return (
    <Card title="Graph settings" header actions={reset}>
      <div className="flex flex-col px-18px pt-6px pb-14px">
        <h3 className={sectionTitle}>Filters</h3>
        <Switch
          label="Pages without links"
          checked={settings.showOrphans}
          onChange={(on) => {
            set('showOrphans', on);
          }}
        />
        <Switch
          label="Pages not created yet"
          checked={settings.showUnresolved}
          onChange={(on) => {
            set('showUnresolved', on);
          }}
        />
        <h3 className={sectionTitle}>Display</h3>
        <Switch
          label="Arrows"
          checked={settings.arrows}
          onChange={(on) => {
            set('arrows', on);
          }}
        />
        {(['labelZoom', 'nodeSize', 'linkWidth'] as const).map(slider)}
        <details className="group">
          <summary className={`${sectionTitle} cursor-pointer`}>Forces</summary>
          {(['centerForce', 'repelForce', 'linkForce', 'linkDistance'] as const).map(slider)}
        </details>
      </div>
    </Card>
  );
}
