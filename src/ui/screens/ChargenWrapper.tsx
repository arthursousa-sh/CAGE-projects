// ChargenWrapper.tsx — M11: making somebody. Five steps on one route: who he is,
// what he looks like, the six amateur moments, how he fights, and the licence.
// Nothing is saved on the way: it is two minutes, and abandoning it costs them.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { buildOriginFromChoices } from '../../career/origin';
import {
  autoPersona, NATIONALITIES, nameProblem, openCareer, randomName, signaturesFor, styleFromOrigin, STYLES, type Persona, type StyleId,
} from '../../career/persona';
import { careerRng, originRng, rollCareerSeed } from '../../career/seed';
import { amateurMoments, balance } from '../../content';
import { formatNumber, t, type MessageKey } from '../../i18n';
import { actionName, archetypeName, nationalityName } from '../../i18n/content';
import { navigate, scrollToTop } from '../../router';
import { HUB_ROUTE, NEW_RUN_ROUTE } from '../../routes';
import type { MomentOption } from '../../state/schema';
import { useCageStore } from '../../state/store';
import { Button } from '../components/Button';
import { ChoiceCard } from '../components/ChoiceCard';
import { FlagChip } from '../components/FlagChip';
import { NameFields } from '../components/NameFields';
import { Options } from '../components/Options';
import { Screen } from '../components/Screen';
import { Segmented } from '../components/Segmented';
import { PortraitEditor } from '../portrait/PortraitEditor';
import { faceFromSeed, serializeFaceCode } from '../portrait/faceCode';
import { play } from '../sound/play';
import { RevealScreen } from './RevealScreen';
import styles from './ChargenWrapper.module.css';

/** The game speaks Portuguese, so the first country on the list is the one most
 *  of its players are from. */
const COUNTRIES = ['Brazil', ...NATIONALITIES.filter((id) => id !== 'Brazil')];

const STEPS = ['who', 'look', 'origin', 'style', 'licence'] as const;
type Step = (typeof STEPS)[number];

export function ChargenWrapper() {
  const setCareer = useCageStore((s) => s.setCareer);
  const length = useCageStore((s) => s.draftLength);
  const seed = useMemo(() => rollCareerSeed(), []);
  const rng = useMemo(() => careerRng(`${seed}:draft`, 'persona', 0), [seed]);
  const faceRng = useMemo(() => originRng(seed), [seed]);
  const [step, setStep] = useState<Step>('who');
  const [persona, setPersona] = useState<Persona>(() => autoPersona(seed, 'allrounder'));
  const [face, setFace] = useState(() => serializeFaceCode(faceFromSeed(faceRng)));
  const [typedName, setTypedName] = useState(false);
  const [chosen, setChosen] = useState<MomentOption[]>([]);
  const origin = useMemo(
    () => (chosen.length >= amateurMoments.length ? buildOriginFromChoices(chosen) : null),
    [chosen],
  );
  const suggested = origin ? styleFromOrigin(origin) : null;
  useEffect(scrollToTop, [step, chosen.length]);

  const patch = (next: Partial<Persona>) => setPersona((held) => ({ ...held, ...next }));
  const pickStyle = (style: StyleId) => patch({ style, signature: signaturesFor(style)[0].id });

  function back() {
    if (step === 'who') navigate(NEW_RUN_ROUTE);
    else if (step === 'origin' && chosen.length > 0) setChosen((held) => held.slice(0, -1));
    else if (step === 'style') {
      setChosen((held) => held.slice(0, -1));
      setStep('origin');
    } else setStep(STEPS[STEPS.indexOf(step) - 1]);
  }

  function answer(option: MomentOption) {
    play('card');
    const next = [...chosen, option];
    setChosen(next);
    if (next.length < amateurMoments.length) return;
    pickStyle(styleFromOrigin(buildOriginFromChoices(next)));
    setStep('style');
  }

  if (step === 'licence' && origin) {
    return (
      <RevealScreen
        career={openCareer({ seed, origin, face, persona, length })}
        title={t('reveal.title')}
        onBegin={(career) => { setCareer(career); navigate(HUB_ROUTE); }}
        back={{ label: t('reveal.redo'), onClick: back }}
      />
    );
  }

  const shell = {
    register: 'file' as const,
    id: 'chargen-wrapper',
    eyebrow: t('chargen.step', { n: formatNumber(STEPS.indexOf(step) + 1), total: formatNumber(STEPS.length) }),
    back: { label: t(step === 'who' ? 'chargen.back.new' : 'chargen.back.previous'), onClick: back },
  };

  if (step === 'who') {
    const valid = nameProblem(persona.name, 'name') === null && nameProblem(persona.nickname ?? '', 'nickname') === null;
    return (
      <Screen
        {...shell} key="who" title={t('chargen.who.title')}
        action={<Button variant="primary" block disabled={!valid} onClick={() => setStep('look')} data-next-step>{t('chargen.next')}</Button>}
      >
        <div class={styles.fields}>
          <div>
            <h2 class={styles.heading}>{t('chargen.nationality')}</h2>
            <Options
              grid label={t('chargen.nationality')} value={persona.nationality} onPick={(nationality) => patch({ nationality, ...(typedName ? {} : { name: randomName(rng, nationality) }) })}
              options={COUNTRIES.map((id) => ({ id, label: nationalityName(id), icon: <FlagChip nationality={id} /> }))}
            />
          </div>
          <NameFields
            key={persona.nationality}
            name={persona.name} nickname={persona.nickname ?? ''} nationality={persona.nationality} style={persona.style} rng={rng}
            onName={(name, typed) => { setTypedName(typed); patch({ name }); }} onNickname={(nickname) => patch({ nickname })}
          />
          <div>
            <h2 class={styles.heading}>{t('chargen.stance')}</h2>
            <Segmented
              label={t('chargen.stance')} value={persona.stance} onPick={(stance) => patch({ stance })}
              options={(['orthodox', 'southpaw'] as const).map((id) => ({ id, label: t(`chargen.stance.${id}`) }))}
            />
          </div>
        </div>
      </Screen>
    );
  }

  if (step === 'look') {
    return (
      <Screen
        {...shell} key="look" title={t('chargen.look.title')}
        action={<Button variant="primary" block onClick={() => setStep('origin')} data-next-step>{t('chargen.next')}</Button>}
      >
        <PortraitEditor
          face={face} gear={persona.gear} stance={persona.stance}
          onChange={(next) => { if (next.face) setFace(next.face); if (next.gear) patch({ gear: next.gear }); }}
          onRandomize={() => { play('card'); setFace(serializeFaceCode(faceFromSeed(faceRng))); }}
        />
      </Screen>
    );
  }

  if (step === 'origin') {
    const moment = amateurMoments[Math.min(chosen.length, amateurMoments.length - 1)];
    return (
      <Screen {...shell} key={`origin-${moment.id}`} title={t('chargen.origin.title')}>
        <p class={styles.count}>{t('chargen.moment', { n: formatNumber(chosen.length + 1), total: formatNumber(amateurMoments.length) })}</p>
        <p class={styles.prompt}>{moment.prompt}</p>
        <div class={styles.options}>
          {moment.options.map((option) => (
            <ChoiceCard key={option.id} label={option.label} consequence={option.text} story onChoose={() => answer(option)} />
          ))}
        </div>
      </Screen>
    );
  }

  return (
    <Screen
      {...shell} key="style" title={t('chargen.style.title')}
      action={<Button variant="primary" block onClick={() => setStep('licence')} data-next-step>{t('chargen.next')}</Button>}
    >
      <div class={styles.fields}>
        <div>
          <h2 class={styles.heading}>{t('chargen.style.pick')}</h2>
          <Options
            label={t('chargen.style.pick')} value={persona.style} onPick={pickStyle}
            options={STYLES.map((id) => ({
              id, label: archetypeName(id), hint: t(`content.style.${id}.blurb`),
              flag: id === suggested ? t('chargen.style.suggested') : undefined,
            }))}
          />
        </div>
        <div>
          <h2 class={styles.heading}>{t('chargen.signature.pick')}</h2>
          <p class={styles.soft}>{t('chargen.signature.hint', { n: formatNumber(balance.signatureUses) })}</p>
          <Options
            label={t('chargen.signature.pick')} value={persona.signature} onPick={(signature) => patch({ signature })}
            options={signaturesFor(persona.style).map(({ id }) => ({ id, label: actionName(id), hint: t(`content.signature.${id}` as MessageKey) }))}
          />
        </div>
      </div>
    </Screen>
  );
}
