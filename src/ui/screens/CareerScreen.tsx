// CareerScreen.tsx — the base a career is run from (Loop 2.3, rebuilt at M16).
// A stranger should be able to read it in one look: who I am, how I am doing,
// who I fight next, and one button for what to do about it. Everything else is a
// tile away.

import { isChampion } from '../../career/divisions';
import { fightLimit, fightsOnRecord } from '../../career/length';
import { ledgerOf } from '../../career/ledger';
import { winStreak } from '../../career/progression';
import { gearOf } from '../../career/persona';
import { sponsorOffers } from '../../career/sponsors';
import { cutThreshold } from '../../career/divisions';
import { balance } from '../../content';
import { formatMoney, formatNumber, t, tn } from '../../i18n';
import { rankingText, recordText, weightClassName } from '../../i18n/content';
import { useCageStore, type CareerState } from '../../state/store';
import { HUB_ROUTE, LADDER_ROUTE, STYLE_ROUTE, TEAM_ROUTE, TITLE_ROUTE } from '../../routes';
import type { Expression } from '../portrait/draw';
import { FaceOff } from '../portrait/FaceOff';
import { Portrait } from '../portrait/Portrait';
import { faceWear } from '../portrait/wear';
import { Bar } from '../components/Bar';
import { Ledger } from '../components/Ledger';
import { NextStep } from '../components/NextStep';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Stamp } from '../components/Stamp';
import { Tag } from '../components/Tag';
import { Tip } from '../components/Tip';
import { settingsLinkProps } from './SettingsScreen';
import styles from './CareerScreen.module.css';

/** He looks the way things are going. */
function moodOf(career: CareerState): Expression {
  const player = career.player!;
  if (career.retired) return 'neutral';
  if (player.condition.health < 40) return 'gassed';
  if (winStreak(career.fightHistory, player.id) >= 2 || isChampion(career)) return 'confident';
  return career.booking && career.booking.weeksLeft <= 1 ? 'focused' : 'neutral';
}

function Tile({ href, label, hint, badge, onClick }: {
  href: string; label: string; hint?: string; badge?: string | null; onClick?: () => void;
}) {
  return (
    <a class={styles.tile} href={href} onClick={onClick}>
      <span class={styles.tileLabel}>{label}</span>
      {hint && <span class={styles.tileHint}>{hint}</span>}
      {badge && <Tag tone="hot">{badge}</Tag>}
    </a>
  );
}

export function CareerScreen() {
  const career = useCageStore((s) => s.career);
  const player = career.player;
  if (!player) return null;

  const belts = Object.values(career.belts).filter((belt) => belt.held).length;
  const booking = career.booking;
  const between = !career.retired && career.activeBout === null;
  const spareTraits = career.traitsUnlocked.length - player.traits.length;
  const openSlots = balance.maxEquippedTraits - player.traits.length;
  const newTraits = Math.min(spareTraits, openSlots);
  const ledger = ledgerOf(career.fightHistory, player.id);

  return (
    <Screen
      register="file"
      id="career-screen"
      eyebrow={t('hub.eyebrow', { week: formatNumber(career.week + 1), division: weightClassName(player.weightClass) })}
      title={player.name}
      back={{ href: TITLE_ROUTE, label: t('hub.back') }}
      action={<NextStep />}
    >
      <Tip id="hub">{t('tip.hub')}</Tip>

      <section class={styles.hero} aria-label={player.name}>
        <Portrait
          face={player.face} crop="body" size="132px" stance={player.stance} gear={gearOf(player)}
          wear={faceWear(player, player.record, career.fightHistory)} expression={moodOf(career)}
        />
        <div class={styles.facts}>
          {player.nickname && <p class={styles.nickname}>“{player.nickname}”</p>}
          <p class={styles.standing}>
            {career.retired && <Stamp>{t('hub.over')}</Stamp>}
            {belts > 0
              ? <Tag tone="gold">{belts > 1 ? t('hub.belts') : t('hub.champion')}</Tag>
              : <Tag>{rankingText(career.ranking)}</Tag>}
          </p>
          <dl class={styles.numbers}>
            <div><dt>{t('hub.record')}</dt><dd>{recordText(player.record)}</dd></div>
            <div><dt>{t('hub.money')}</dt><dd>{formatMoney(career.purse)}</dd></div>
          </dl>
          <Bar
            label={t('hub.condition')} value={player.condition.health}
            tone={player.condition.health < 45 ? 'warn' : 'default'}
            note={player.condition.health < 45
              ? t('hub.condition.low', { floor: formatNumber(balance.retirementHealthFloor) }) : undefined}
          />
          <Bar label={t('hub.hype')} value={career.hype} />
          <p class={styles.count}>
            {t('hub.fights', {
              n: formatNumber(Math.min(fightLimit(career), fightsOnRecord(player) + (career.retired ? 0 : 1))),
              total: formatNumber(fightLimit(career)),
            })}
          </p>
        </div>
      </section>

      {booking && (
        <Sheet
          title={t(`content.stakes.${booking.offer.kind}`)}
          caption={booking.weeksLeft === 0 ? t('hub.booked.week') : t('hub.booked.in', { weeks: tn('common.weeks', booking.weeksLeft) })}
        >
          <FaceOff a={player} b={booking.offer.opponent} wear={faceWear(player, player.record, career.fightHistory)} />
          {!career.activeBout && (
            <div class={styles.readiness}>
              <Bar label={t('camp.prep')} value={booking.prep} />
              <Bar
                label={t('camp.cut')} value={career.weightCutProgress} goal={cutThreshold(career)}
                tone={career.weightCutProgress >= cutThreshold(career) ? 'good' : 'default'}
              />
            </div>
          )}
        </Sheet>
      )}

      <nav class={styles.menu} aria-label={t('hub.menu')}>
        <Tile href={`#${LADDER_ROUTE}`} label={t('hub.menu.ladder')} hint={t('hub.menu.ladder.hint')} />
        {between && (
          <>
            <Tile
              href={`#${STYLE_ROUTE}`} label={t('hub.menu.style')} hint={t('hub.menu.style.hint')}
              badge={newTraits > 0 ? t('hub.menu.new', { n: formatNumber(newTraits) }) : null}
            />
            <Tile
              href={`#${TEAM_ROUTE}`} label={t('hub.menu.team')} hint={t('hub.menu.team.hint')}
              badge={career.deals.length === 0 && sponsorOffers(career).length > 0
                ? t('hub.menu.new', { n: formatNumber(sponsorOffers(career).length) }) : null}
            />
          </>
        )}
        <Tile href="#/card" label={t('hub.menu.card')} hint={t('hub.menu.card.hint')} />
        <Tile {...settingsLinkProps(HUB_ROUTE)} label={t('hub.menu.settings')} />
      </nav>

      {ledger.length > 0 && (
        <Sheet variant="carbon" title={t('hub.recent')}>
          <Ledger entries={ledger} limit={4} />
        </Sheet>
      )}
    </Screen>
  );
}
