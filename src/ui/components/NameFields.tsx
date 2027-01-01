// NameFields.tsx — M11: what he is called. Used when he is made and again in
// #/style. The filter runs on what was typed and says which rule it broke; a
// suggestion is always one that already passes.

import { useState } from 'preact/hooks';
import { nameProblem, nicknameSuggestions, randomName, NAME_MAX, NICKNAME_MAX } from '../../career/persona';
import type { RNG } from '../../engine';
import { t, type MessageKey } from '../../i18n';
import { Button } from './Button';
import styles from './NameFields.module.css';

interface NameFieldsProps {
  name: string;
  nickname: string;
  nationality: string;
  style: string;
  /** Draws the suggestions. Cosmetic: nothing in the career depends on it. */
  rng: RNG;
  /** `typed` is false for a drawn name, which a change of country may replace. */
  onName: (name: string, typed: boolean) => void;
  onNickname: (nickname: string) => void;
}

function Problem({ id, text, kind }: { id: string; text: string; kind: 'name' | 'nickname' }) {
  const problem = nameProblem(text, kind);
  return problem && <p id={id} class={styles.problem} role="alert">{t(`chargen.problem.${problem}` as MessageKey)}</p>;
}

export function NameFields({ name, nickname, nationality, style, rng, onName, onNickname }: NameFieldsProps) {
  const [ideas, setIdeas] = useState(() => nicknameSuggestions(rng, style, nationality));
  return (
    <div class={styles.root}>
      <div>
        <label class={styles.label} for="fighter-name">{t('chargen.name')}</label>
        <div class={styles.row}>
          <input
            id="fighter-name" class={styles.input} type="text" value={name} maxLength={NAME_MAX + 8} autocomplete="off"
            aria-invalid={nameProblem(name, 'name') !== null} aria-describedby="fighter-name-problem"
            onInput={(event) => onName(event.currentTarget.value, true)}
          />
          <Button onClick={() => onName(randomName(rng, nationality), false)}>{t('chargen.name.roll')}</Button>
        </div>
        <Problem id="fighter-name-problem" text={name} kind="name" />
      </div>
      <div>
        <label class={styles.label} for="fighter-nickname">{t('chargen.nickname')}</label>
        <input
          id="fighter-nickname" class={styles.input} type="text" value={nickname} maxLength={NICKNAME_MAX + 8} autocomplete="off"
          placeholder={t('chargen.nickname.none')} aria-invalid={nameProblem(nickname, 'nickname') !== null}
          aria-describedby="fighter-nickname-problem" onInput={(event) => onNickname(event.currentTarget.value)}
        />
        <Problem id="fighter-nickname-problem" text={nickname} kind="nickname" />
        <p class={styles.hint}>{t('chargen.nickname.optional')}</p>
        <div class={styles.ideas}>
          {ideas.map((idea) => (
            <button key={idea} type="button" class={styles.idea} aria-pressed={idea === nickname} onClick={() => onNickname(idea)}>{idea}</button>
          ))}
          <button type="button" class={`${styles.idea} ${styles.more}`} onClick={() => setIdeas(nicknameSuggestions(rng, style, nationality))}>
            {t('chargen.nickname.roll')}
          </button>
        </div>
      </div>
    </div>
  );
}
