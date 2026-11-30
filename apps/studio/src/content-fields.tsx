import { useState } from 'react';
import { Plus, Trash2 } from './studio-icons.tsx';
import type { ContentRecord, GameEffect } from '@aigdk/schemas';
import type { GameInspection } from './contracts.ts';
import { Button } from './button.tsx';
import { IconButton } from './icon-button.tsx';
import { Input, NativeSelect, Textarea } from './form-controls.tsx';

type Line = Extract<ContentRecord, { kind: 'dialogue' }>['lines'][number];
type Visual = ContentRecord['variants'][number];

function nextId(existing: readonly { id: string }[], base: string) {
  let i = 1;
  while (existing.some(({ id }) => id === base + '-' + i)) i++;
  return base + '-' + i;
}

export function VariantsEditor({ assets, value = [], label = 'Visual variants', name = 'variants' }: {
  assets: GameInspection['assets']; value?: Visual[] | undefined; label?: string; name?: string;
}) {
  const [variants, setVariants] = useState(value);
  const images = assets?.filter(({ kind }) => kind === 'image') ?? [];
  return <fieldset className="content-fields">
    <legend>{label}</legend>
    <input type="hidden" name={name} value={JSON.stringify(variants)} />
    {variants.map((variant, index) => <div className="content-field-row" key={index}>
      <label>Variant ID<Input required value={variant.id} onChange={(event) => change(index, { id: event.target.value })} /></label>
      <label>Label<Input required value={variant.label} onChange={(event) => change(index, { label: event.target.value })} /></label>
      <label>Image<NativeSelect aria-label="Image" required value={variant.assetId} onChange={(event) => change(index, { assetId: event.target.value })}>
        <option value="">Choose image</option>
        {images.map(({ id, title }) => <option value={id} key={id}>{title ?? id}</option>)}
      </NativeSelect></label>
      <IconButton size="icon-sm" variant="destructive" label={`Remove variant ${index + 1}`}
        onClick={() => setVariants((current) => current.filter((_, i) => index !== i))}><Trash2 aria-hidden="true" /></IconButton>
    </div>)}
    <Button type="button" variant="outline" disabled={!images.length}
      onClick={() => setVariants((current) => [...current, { id: nextId(current, 'look'), label: '', assetId: '' }])}><Plus />Add variant</Button>
  </fieldset>;

  function change(index: number, patch: Partial<Visual>) {
    setVariants((current) => current.map((variant, i) => i === index ? { ...variant, ...patch } : variant));
  }
}

export function DialogueEditor({ game, value = [] }: { game: GameInspection; value?: Line[] | undefined }) {
  const [lines, setLines] = useState(value);
  const speakers = game.catalog?.filter(({ kind }) => kind === 'character' || kind === 'group') ?? [];
  const actors = game.catalog?.filter(({ kind }) => kind === 'character' || kind === 'group' || kind === 'creature') ?? [];
  const encounters = game.catalog?.filter(({ kind }) => kind === 'encounter') ?? [];
  const voices = game.assets?.filter(({ kind }) => kind === 'audio') ?? [];
  const positions = ['left', 'center', 'right'] as const;

  return <fieldset className="content-fields">
    <legend>Dialogue lines</legend>
    <input type="hidden" name="lines" value={JSON.stringify(lines)} />
    {lines.map((line, index) => {
      function changePortrait(position: Line['portraits'][number]['position'], actorId: string, variantId?: string) {
        const portraits = line.portraits.filter((entry) => entry.position !== position);
        if (actorId) portraits.push({ position, actorId, variantId });
        change(index, { portraits });
      }
      function changeChoice(i: number, patch: Partial<Line['choices'][number]>) {
        change(index, { choices: line.choices.map((choice, index) => index === i ? { ...choice, ...patch } : choice) });
      }
      return <details className="scene-details dialogue-edit-line" key={index} open>
      <summary>{line.id}{line.text && ' · ' + line.text.slice(0, 70)}</summary>
      <div className="content-field-row">
        <label>Line ID<Input required value={line.id} onChange={(event) => change(index, { id: event.target.value })} /></label>
        <label>Speaker<NativeSelect value={line.speakerId ?? ''} onChange={(event) => change(index, { speakerId: event.target.value || undefined })}>
          <option value="">Narration</option>
          {speakers.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
        </NativeSelect></label>
        <label>Voice clip<NativeSelect value={line.voiceId ?? ''} onChange={(event) => change(index, { voiceId: event.target.value || undefined })}>
          <option value="">None</option>
          {voices.map(({ id, title }) => <option key={id} value={id}>{title ?? id}</option>)}
        </NativeSelect></label>
      </div>
      <label>Line text<Textarea required rows={2} value={line.text} onChange={(event) => change(index, { text: event.target.value })} /></label>
      <div className="content-field-row">{positions.map((position) => {
        const portrait = line.portraits.find((entry) => entry.position === position);
        const variants = actors.find(({ id }) => id === portrait?.actorId)?.variants ?? [];
        return <div key={position}>
          <label>{position[0]!.toUpperCase() + position.slice(1)} portrait<NativeSelect value={portrait?.actorId ?? ''}
            onChange={(event) => changePortrait(position, event.target.value)}>
            <option value="">Empty</option>
            {actors.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </NativeSelect></label>
          {portrait && <label>Pose<NativeSelect value={portrait.variantId ?? ''} onChange={(event) =>
            changePortrait(position, portrait.actorId, event.target.value || undefined)}>
            <option value="">Current look</option>
            {variants.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </NativeSelect></label>}
        </div>;
      })}</div>
      <label>Next line<NativeSelect disabled={line.choices.length > 0} value={line.next ?? ''}
        onChange={(event) => change(index, { next: event.target.value || undefined })}>
        <option value="">Follow line order</option>{lines.map(({ id }, i) => <option value={id} key={i}>{id}</option>)}
      </NativeSelect></label>
      {line.choices.map((choice, choiceIndex) => <div className="content-fields" key={choiceIndex}>
        <div className="content-field-row">
          <label>Choice ID<Input required value={choice.id} onChange={(event) => changeChoice(choiceIndex, { id: event.target.value })} /></label>
          <label>Choice text<Input required value={choice.text} onChange={(event) => changeChoice(choiceIndex, { text: event.target.value })} /></label>
          <label>Next line or encounter<NativeSelect value={choice.encounterId ? 'encounter:' + choice.encounterId : choice.next ? 'line:' + choice.next : ''}
            onChange={(event) => {
              const [kind, id] = event.target.value.split(':');
              changeChoice(choiceIndex, { next: kind === 'line' ? id : undefined, encounterId: kind === 'encounter' ? id : undefined });
            }}>
            <option value="">End dialogue</option>
            <optgroup label="Lines">{lines.map(({ id }, i) => <option key={i} value={'line:' + id}>{id}</option>)}</optgroup>
            <optgroup label="Encounters">{encounters.map(({ id, title }) => <option key={id} value={'encounter:' + id}>{title}</option>)}</optgroup>
          </NativeSelect></label>
          <IconButton variant="destructive" size="icon-sm" label={`Remove choice ${choiceIndex + 1}`}
            onClick={() => change(index, { choices: line.choices.filter((_, i) => i !== choiceIndex) })}><Trash2 aria-hidden="true" /></IconButton>
        </div>
        <EffectsField key={line.id + '/' + choice.id} label="Choice effects" effects={choice.effects} onChange={(effects) => changeChoice(choiceIndex, { effects })} />
      </div>)}
      <EffectsField key={line.id} label="Line entry effects" effects={line.onEnter} onChange={(onEnter) => change(index, { onEnter })} />
      <div className="hotspot-list">
        <Button type="button" variant="outline" onClick={() => change(index, { choices: [...line.choices,
          { id: nextId(line.choices, 'choice'), text: '', effects: [] }] })}><Plus />Add choice</Button>
        <Button type="button" variant="destructive" size="sm" onClick={() => setLines((current) => current.filter((_, i) => index !== i))}><Trash2 aria-hidden="true" />Remove line</Button>
      </div>
    </details>;
    })}
    <Button type="button" variant="outline" onClick={() => setLines((current) => [...current, {
      id: nextId(current, 'line'), text: '', portraits: [], choices: [], onEnter: [],
    }])}><Plus />Add line</Button>
  </fieldset>;

  function change(index: number, patch: Partial<Line>) {
    setLines((current) => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  }
}

function EffectsField({ label, effects, onChange }: {
  label: string; effects: GameEffect[]; onChange: (effects: GameEffect[]) => void;
}) {
  return <label>{label}<Textarea aria-label={label} className="content-json" spellCheck={false} defaultValue={JSON.stringify(effects, null, 2)}
    rows={2} onChange={(event) => {
      const field = event.currentTarget;
      try {
        const value: unknown = JSON.parse(field.value);
        if (!Array.isArray(value)) throw new Error();
        field.setCustomValidity('');
        onChange(value as GameEffect[]);
      } catch { field.setCustomValidity('Enter a JSON array of effects.'); }
    }} /></label>;
}
