import { useState } from 'react';
import type { SceneManifest } from '@aigdk/schemas';
import { Input } from './form-controls.tsx';
import { SelectField } from './select.tsx';

export function SceneGroupField({ scenes, value, onChange, disabled }: {
  scenes: SceneManifest;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  disabled?: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const groups = [...new Set(scenes.flatMap(({ group }) => group ? [group] : []))];
  if (!creating && value && !groups.includes(value)) groups.push(value);

  return <div className="grid gap-2">
    <SelectField label="Scene group" value={creating ? 'new' : value ? 'group:' + value : 'root'}
      disabled={disabled ?? false}
      options={[
        { value: 'root', label: 'Root (no group)' },
        { label: 'Existing groups', options: groups.map((group) => ({ value: 'group:' + group, label: group })) },
        { value: 'new', label: 'New group…' },
      ]}
      onValueChange={(selection) => {
        setCreating(selection === 'new');
        onChange(selection.startsWith('group:') ? selection.slice('group:'.length) : undefined);
      }} />
    {creating && <label className="grid gap-1 text-xs font-medium">New group name
      <Input value={value ?? ''} required pattern=".*\S.*" maxLength={80} disabled={disabled}
        onChange={(event) => onChange(event.target.value)} />
    </label>}
  </div>;
}
