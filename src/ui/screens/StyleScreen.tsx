// StyleScreen.tsx — M11 to M13: the fighter himself. What he is good at, what
// that has earned him, the move with his name on it, the weight he fights at,
// and how he looks doing it.

import { useMemo, useState } from 'preact/hooks';
import { divisionIndex, divisionMoves, moveDivision, type DivisionMove } from '../../career/divisions';
import { gearOf, nameProblem, WALKOUTS, type WalkoutId } from '../../career/persona';
import { careerRng } from '../../career/seed';
import { toggleTrait } from '../../career/traits';
import { attributeMeta, balance, traits } from '../../content';
import type { Fighter, Gear } from '../../engine/types';
import { formatNumber, t, type MessageKey } from '../../i18n';
import { actionName, archetypeName, attributeLabel, divisionName, traitEffect, traitName, walkoutName } from '../../i18n/content';
import { HUB_ROUTE } from '../../routes';
import { useCageStore } from '../../state/store';
import { Bar } from '../components/Bar';
import { Button } from '../components/Button';
import { NameFields } from '../components/NameFields';
import { Options } from '../components/Options';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Tag } from '../components/Tag';
import { Tip } from '../components/Tip';
import { GLOVES, SHORTS } from '../portrait/palette';
import { Portrait } from '../portrait/Portrait';
import { faceWear } from '../portrait/wear';
import { play } from '../sound/play';
import styles from './StyleScreen.module.css';

function rankingAfter(move: DivisionMove): string {
  if (move.ranking === null) return t('style.division.ranking.none');
  return move.ranking === 1 ? t('style.division.ranking.belt') : t('style.division.ranking.seed', { n: formatNumber(move.ranking) });
}

function Swatches({ label, colours, value, names, onPick }: {
  label: string; colours: readonly string[]; value: number; names: 'shorts' | 'gloves'; onPick: (index: number) => void;
}) {
  return (
    <div role="group" aria-label={label} class={styles.swatchRow}>
      <span>{label}</span>
      <div class={styles.swatches}>
        {colours.map((colour, i) => (
          <button
            key={colour} type="button" class={styles.swatch} style={`--swatch:${colour}`} aria-pressed={i === value}
            aria-label={t(`content.${names}.${i}` as MessageKey)} onClick={() => onPick(i)}
          />
        ))}
      </div>
    </div>
  );
}

/** Names and colours can change at any point between fights; nothing the engine
 *  reads is in here, which is why a daily run may do it too. */
function LookEditor({ player, onSave }: { player: Fighter; onSave: (look: Pick<Fighter, 'name' | 'nickname' | 'gear' | 'walkout'>) => void }) {
  const seed = useCageStore((s) => s.career.seed);
  const rng = useMemo(() => careerRng(`${seed}:look`, 'persona', 0), [seed]);
  const [name, setName] = useState(player.name);
  const [nickname, setNickname] = useState(player.nickname ?? '');
  const [gear, setGear] = useState<Gear>(gearOf(player));
  const [walkout, setWalkout] = useState<WalkoutId>((player.walkout as WalkoutId | undefined) ?? 'calm');
  const valid = nameProblem(name, 'name') === null && nameProblem(nickname, 'nickname') === null;
  return (
    <div class={styles.look}>
      <div class={styles.preview}><Portrait face={player.face} crop="body" size="132px" stance={player.stance} gear={gear} /></div>
      <Swatches label={t('chargen.slot.shorts')} colours={SHORTS} names="shorts" value={gear.shorts} onPick={(shorts) => setGear({ ...gear, shorts })} />
      <Swatches label={t('chargen.slot.gloves')} colours={GLOVES} names="gloves" value={gear.gloves} onPick={(gloves) => setGear({ ...gear, gloves })} />
      <NameFields
        name={name} nickname={nickname} nationality={player.nationality} style={player.archetype} rng={rng}
        onName={setName} onNickname={setNickname}
      />
      <Options
        grid label={t('reveal.walkout')} value={walkout} onPick={setWalkout}
        options={WALKOUTS.map((id) => ({ id, label: walkoutName(id) }))}
      />
      <Button
        variant="primary" block disabled={!valid}
        onClick={() => onSave({ name: name.trim(), nickname: nickname.trim() || null, gear, walkout })}
      >
        {t('style.look.save')}
      </Button>
    </div>
  );
}

export function StyleScreen() {
  const career = useCageStore((s) => s.career);
  const setCareer = useCageStore((s) => s.setCareer);
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState<DivisionMove | null>(null);
  const player = career.player;
  if (!player) return null;

  const threshold = balance.traitUnlockThreshold;
  const max = balance.maxEquippedTraits;
  const full = player.traits.length >= max;
  const moves = divisionMoves(career);

  return (
    <Screen
      register="file"
      id="style-screen"
      eyebrow={`${archetypeName(player.archetype)} · ${t(`chargen.stance.${player.stance}`)}`}
      title={t('style.title')}
      back={{ href: HUB_ROUTE, label: t('app.back.career') }}
    >
      <Tip id="style">{t('tip.style', { n: formatNumber(threshold), max: formatNumber(max) })}</Tip>

      <div class={styles.attributes}>
        <Portrait
          face={player.face} crop="body" size="124px" stance={player.stance} gear={gearOf(player)}
          wear={faceWear(player, player.record, career.fightHistory)}
        />
        <div class={styles.bars}>
          {attributeMeta.map(({ id }) => (
            <Bar key={id} label={attributeLabel(id)} value={player.attributes[id as keyof Fighter['attributes']]} goal={threshold} />
          ))}
        </div>
      </div>
      <p class={styles.soft}>{t('style.attributes.hint', { n: formatNumber(threshold) })}</p>

      <Sheet title={t('style.traits')} caption={t('style.traits.used', { used: formatNumber(player.traits.length), max: formatNumber(max) })}>
        <ul class={styles.list}>
          {traits.map((trait) => {
            const unlocked = career.traitsUnlocked.includes(trait.id);
            const using = player.traits.includes(trait.id);
            const name = traitName(trait.id);
            return (
              <li key={trait.id} class={`${styles.trait}${unlocked ? '' : ` ${styles.locked}`}`} data-trait={trait.id}>
                <div>
                  <strong>{name}</strong>
                  <p class={styles.soft}>{traitEffect(trait)}</p>
                  {!unlocked && (
                    <p class={styles.soft}>
                      {t('style.trait.locked', { attribute: attributeLabel(trait.attribute), n: formatNumber(threshold) })}
                    </p>
                  )}
                </div>
                {unlocked && (
                  <Button
                    variant={using ? 'primary' : 'ghost'} aria-pressed={using} disabled={!using && full}
                    aria-label={t(using ? 'style.trait.drop.aria' : 'style.trait.use.aria', { name })}
                    onClick={() => { play('card'); setCareer(toggleTrait(career, trait.id)); }}
                  >
                    {t(using ? 'style.trait.drop' : 'style.trait.use')}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Sheet>

      {player.signature && (
        <Sheet title={t('style.signature')} caption={t('style.signature.uses', { n: formatNumber(balance.signatureUses) })}>
          <p><strong>{actionName(player.signature)}</strong></p>
          <p class={styles.soft}>{t(`content.signature.${player.signature}` as MessageKey)}</p>
        </Sheet>
      )}

      <Sheet title={t('style.division')}>
        <p>{t('style.division.now', { division: divisionName(player.weightClass) })}</p>
        {career.booking ? <p class={styles.soft}>{t('style.division.booked')}</p> : leaving ? (
          <div class={styles.move}>
            <p>{t(`style.division.${leaving.direction}.hint`)} {rankingAfter(leaving)}</p>
            <Button variant="primary" block onClick={() => { play('stamp'); setCareer(moveDivision(career, leaving.to)); setLeaving(null); }}>
              {t('style.division.confirm', { division: divisionName(leaving.to) })}
            </Button>
            <Button block onClick={() => setLeaving(null)}>{t('style.division.cancel')}</Button>
          </div>
        ) : (
          <div class={styles.move}>
            {[...moves].sort((a, b) => divisionIndex(b.to) - divisionIndex(a.to)).map((move) => (
              <Button key={move.to} block data-move={move.direction} onClick={() => setLeaving(move)}>
                {t(`style.division.${move.direction}`, { division: divisionName(move.to) })}
              </Button>
            ))}
          </div>
        )}
      </Sheet>

      <Sheet title={t('style.look')}>
        {editing ? (
          <LookEditor
            player={player}
            onSave={(look) => { setCareer({ ...career, player: { ...player, ...look } }); setEditing(false); }}
          />
        ) : (
          <>
            <p class={styles.lookLine}>
              <strong>{player.name}</strong>
              {player.nickname && <span>“{player.nickname}”</span>}
              <Tag>{walkoutName(player.walkout ?? 'calm')}</Tag>
            </p>
            <Button block onClick={() => setEditing(true)}>{t('style.look.edit')}</Button>
          </>
        )}
      </Sheet>
    </Screen>
  );
}
