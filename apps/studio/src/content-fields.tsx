import { useState } from 'react';
import { Plus, Trash2 } from './studio-icons.tsx';
import type { ContentRecord, GameEffect } from '@aigdk/schemas';
import type { GameInspection } from './contracts.ts';
import { Button } from './button.tsx';
import { IconButton } from './icon-button.tsx';
import { Input, Textarea } from './form-controls.tsx';
import { SelectField } from './select.tsx';
import { DialoguePreview } from './dialogue-preview.tsx';

type Line = Extract<ContentRecord, { kind: 'dialogue' }>['lines'][number];
type Visual = ContentRecord['variants'][number];

function nextId(existing: readonly { id: string }[], base: string) {
  let i = 1;
  while (existing.some(({ id }) => id === base + '-' + i)) i++;
  return base + '-' + i;
}

export function VariantsEditor({ assets, value = [], label = 'Visual variants', name = 'variants', selectedId, onValueChange }: {
  assets: GameInspection['assets']; value?: Visual[] | undefined; label?: string; name?: string; selectedId?: string | undefined;
  onValueChange?: (variants: Visual[]) => void;
}) {
  const [draft, setDraft] = useState(value);
  const variants = onValueChange ? value : draft;
  const setVariants = onValueChange ?? setDraft;
  const images = assets?.filter(({ kind }) => kind === 'image') ?? [];
  return <fieldset className="content-fields">
    <legend>{label}</legend>
    <input type="hidden" name={name} value={JSON.stringify(variants)} />
    {variants.map((variant, index) => <div className="content-field-row" key={index} data-current={variant.id === selectedId || undefined}>
      <label>Variant ID<Input required value={variant.id} onChange={(event) => change(index, { id: event.target.value })} /></label>
      <label>Label<Input required value={variant.label} onChange={(event) => change(index, { label: event.target.value })} /></label>
      <SelectField label="Image" required placeholder="Choose image" value={variant.assetId || null}
        onValueChange={(assetId) => change(index, { assetId })}
        options={images.map(({ id, title }) => ({ value: id, label: title ?? id }))} />
      <IconButton size="icon-sm" variant="destructive" label={`Remove variant ${index + 1}`}
        onClick={() => setVariants(variants.filter((_, i) => index !== i))}><Trash2 aria-hidden="true" /></IconButton>
    </div>)}
    <Button type="button" variant="outline" disabled={!images.length}
      onClick={() => setVariants([...variants, { id: nextId(variants, 'look'), label: '', assetId: '' }])}><Plus />Add variant</Button>
  </fieldset>;

  function change(index: number, patch: Partial<Visual>) {
    setVariants(variants.map((variant, i) => i === index ? { ...variant, ...patch } : variant));
  }
}

export function DialogueEditor({ game, value = [], recordId }: { game: GameInspection; value?: Line[] | undefined; recordId?: string | undefined }) {
  const [lines, setLines] = useState(value);
  const speakers = game.catalog?.filter(({ kind }) => kind === 'character' || kind === 'group') ?? [];
  const actors = game.catalog?.filter(({ kind }) => kind === 'character' || kind === 'group' || kind === 'creature') ?? [];
  const encounters = game.catalog?.filter(({ kind }) => kind === 'encounter') ?? [];
  const voices = game.assets?.filter(({ kind }) => kind === 'audio') ?? [];
  const positions = ['left', 'center', 'right'] as const;

  return <fieldset className="content-fields">
    <legend>Dialogue lines</legend>
    <input type="hidden" name="lines" value={JSON.stringify(lines)} />
    <DialoguePreview key={JSON.stringify(lines)} game={game} lines={lines} recordId={recordId} />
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
        <SelectField label="Speaker" value={line.speakerId ?? ''}
          onValueChange={(value) => change(index, { speakerId: value || undefined })}
          options={[{ value: '', label: 'Narration' }, ...speakers.map(({ id, title }) => ({ value: id, label: title }))]} />
        <SelectField label="Voice clip" value={line.voiceId ?? ''}
          onValueChange={(value) => change(index, { voiceId: value || undefined })}
          options={[{ value: '', label: 'None' }, ...voices.map(({ id, title }) => ({ value: id, label: title ?? id }))]} />
      </div>
      <label>Line text<Textarea required rows={2} value={line.text} onChange={(event) => change(index, { text: event.target.value })} /></label>
      <div className="content-field-row">{positions.map((position) => {
        const portrait = line.portraits.find((entry) => entry.position === position);
        const variants = actors.find(({ id }) => id === portrait?.actorId)?.variants ?? [];
        return <div key={position}>
          <SelectField label={position[0]!.toUpperCase() + position.slice(1) + ' portrait'} value={portrait?.actorId ?? ''}
            onValueChange={(value) => changePortrait(position, value)}
            options={[{ value: '', label: 'Empty' }, ...actors.map(({ id, title }) => ({ value: id, label: title }))]} />
          {portrait && <SelectField label="Pose" value={portrait.variantId ?? ''}
            onValueChange={(value) => changePortrait(position, portrait.actorId, value || undefined)}
            options={[{ value: '', label: 'Current look' }, ...variants.map(({ id, label }) => ({ value: id, label }))]} />}
        </div>;
      })}</div>
      <SelectField label="Next line" disabled={line.choices.length > 0} value={line.next ?? ''}
        onValueChange={(value) => change(index, { next: value || undefined })}
        options={[{ value: '', label: 'Follow line order' }, ...lines.map(({ id }) => ({ value: id, label: id }))]} />
      {line.choices.map((choice, choiceIndex) => <div className="content-fields" key={choiceIndex}>
        <div className="content-field-row">
          <label>Choice ID<Input required value={choice.id} onChange={(event) => changeChoice(choiceIndex, { id: event.target.value })} /></label>
          <label>Choice text<Input required value={choice.text} onChange={(event) => changeChoice(choiceIndex, { text: event.target.value })} /></label>
          <SelectField label="Next line or encounter"
            value={choice.encounterId ? 'encounter:' + choice.encounterId : choice.next ? 'line:' + choice.next : ''}
            onValueChange={(value) => {
              const [kind, id] = value.split(':');
              changeChoice(choiceIndex, { next: kind === 'line' ? id : undefined, encounterId: kind === 'encounter' ? id : undefined });
            }} options={[
              { value: '', label: 'End dialogue' },
              { label: 'Lines', options: lines.map(({ id }) => ({ value: 'line:' + id, label: id })) },
              { label: 'Encounters', options: encounters.map(({ id, title }) => ({ value: 'encounter:' + id, label: title })) },
            ]} />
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
