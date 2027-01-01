// PortraitEditor.tsx — M15: the mirror. The picture stays in view while the
// slots change under it, grouped so a phone shows four controls at a time
// instead of a fourteen-row form.

import { useState } from 'preact/hooks';
import { t, type MessageKey } from '../../i18n';
import type { Gear } from '../../engine/types';
import { Button } from '../components/Button';
import { Segmented } from '../components/Segmented';
import { parseFaceCode, serializeFaceCode, SLOT_COUNTS, type FaceCode } from './faceCode';
import { FEATURE_LABELS } from './labels';
import { GLOVES, HAIR_COLORS, SHORTS, SKIN_TONES } from './palette';
import { Portrait } from './Portrait';
import styles from './PortraitEditor.module.css';

type Slot = keyof FaceCode | 'shorts' | 'gloves';

const GROUPS = {
  body: ['skin', 'build', 'shorts', 'gloves'],
  face: ['head', 'brow', 'eyes', 'nose', 'mouth'],
  hair: ['hair', 'hairColor', 'facialHair'],
  marks: ['marks', 'gear'],
} as const satisfies Record<string, readonly Slot[]>;
type Group = keyof typeof GROUPS;
const GROUP_IDS = Object.keys(GROUPS) as Group[];

const SWATCHES: Partial<Record<Slot, readonly string[]>> = {
  skin: SKIN_TONES, hairColor: HAIR_COLORS, shorts: SHORTS, gloves: GLOVES,
};

const isGear = (slot: Slot): slot is keyof Gear => slot === 'shorts' || slot === 'gloves';
const countOf = (slot: Slot) => (slot === 'shorts' ? SHORTS.length : slot === 'gloves' ? GLOVES.length : SLOT_COUNTS[slot]);
const nameOf = (slot: Slot, value: number) =>
  t((isGear(slot) ? `content.${slot}.${value}` : FEATURE_LABELS[slot][value]) as MessageKey);

interface PortraitEditorProps {
  face: string;
  gear: Gear;
  stance: 'orthodox' | 'southpaw';
  onChange: (next: { face?: string; gear?: Gear }) => void;
  onRandomize: () => void;
}

export function PortraitEditor({ face, gear, stance, onChange, onRandomize }: PortraitEditorProps) {
  const [group, setGroup] = useState<Group>('body');
  const code = parseFaceCode(face);
  const valueOf = (slot: Slot) => (isGear(slot) ? gear[slot] : code[slot]);

  function step(slot: Slot, delta: number) {
    const count = countOf(slot);
    const next = (valueOf(slot) + delta + count) % count;
    if (isGear(slot)) onChange({ gear: { ...gear, [slot]: next } });
    else onChange({ face: serializeFaceCode({ ...code, [slot]: next }) });
  }

  return (
    <div class={styles.root}>
      <div class={styles.photo}>
        <Portrait face={code} crop={group === 'body' ? 'body' : 'bust'} size={group === 'body' ? '148px' : '200px'} gear={gear} stance={stance} />
        <Button onClick={onRandomize}>{t('chargen.editor.randomize')}</Button>
      </div>
      <Segmented
        label={t('chargen.editor.groups')}
        options={GROUP_IDS.map((id) => ({ id, label: t(`chargen.group.${id}`) }))}
        value={group}
        onPick={setGroup}
      />
      <div class={styles.fields}>
        {GROUPS[group].map((slot) => {
          const label = t(`chargen.slot.${slot}` as MessageKey);
          const value = valueOf(slot);
          const swatches = SWATCHES[slot];
          return (
            <div key={slot} class={styles.field} role="group" aria-label={label}>
              <Button aria-label={t('chargen.editor.prev', { label })} onClick={() => step(slot, -1)}>{'←'}</Button>
              <span class={styles.value}>
                <span class={styles.label}>{label}</span>
                <span class={styles.name} aria-live="polite">
                  {swatches && <span class={styles.swatch} style={`background:${swatches[value]}`} aria-hidden="true" />}
                  {nameOf(slot, value)}
                </span>
              </span>
              <Button aria-label={t('chargen.editor.next', { label })} onClick={() => step(slot, 1)}>{'→'}</Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
