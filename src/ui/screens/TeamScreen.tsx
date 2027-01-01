// TeamScreen.tsx — M13: the people a career runs on. Who is in the corner, where
// he trains, who can be hired, who pays, and what happens when he neglects any
// of them. Everything bought here changes a number somewhere else, and says so.

import { castFace, CAST_SHIRTS } from '../../career/cast';
import { resolveGym } from '../../career/gym';
import { MAX_DEALS, signDeal, sponsorById, sponsorOffers } from '../../career/sponsors';
import { cornerCoach, hireStaff, staffCost, STAFF_ROLES, type StaffRole } from '../../career/staff';
import { balance } from '../../content';
import { formatMoney, formatNumber, t, tn, type MessageKey } from '../../i18n';
import { backgroundName, nationalityName, specialtyName, sponsorName, temperamentName } from '../../i18n/content';
import { HUB_ROUTE } from '../../routes';
import { useCageStore } from '../../state/store';
import { Bar } from '../components/Bar';
import { Button } from '../components/Button';
import { FormRow } from '../components/FormRow';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Tag } from '../components/Tag';
import { Tip } from '../components/Tip';
import { Portrait } from '../portrait/Portrait';
import { play } from '../sound/play';
import styles from './TeamScreen.module.css';

const percent = (share: number): string => formatNumber(Math.round(share * 100));

/** What the next hire would change, from the number the game will use. */
const STAFF_EFFECT: Record<StaffRole, string> = {
  coach: formatNumber(balance.staff.coachAcuity),
  physio: formatNumber(balance.staff.physioRecovery),
  nutrition: formatNumber(balance.staff.nutritionWeight),
  partners: percent(balance.staff.partnersGain),
};

export function TeamScreen() {
  const career = useCageStore((s) => s.career);
  const setCareer = useCageStore((s) => s.setCareer);
  if (!career.player) return null;

  const coach = cornerCoach(career);
  const gym = resolveGym(career);
  const offers = sponsorOffers(career);
  const levels = balance.staff.costs.length;

  function hire(role: StaffRole) {
    play('cash');
    setCareer(hireStaff(career, role));
  }
  function sign(id: string) {
    play('stamp');
    setCareer(signDeal(career, id));
  }

  return (
    <Screen
      register="file"
      id="team-screen"
      eyebrow={t('team.eyebrow', { money: formatMoney(career.purse) })}
      title={t('team.title')}
      back={{ href: HUB_ROUTE, label: t('app.back.career') }}
    >
      <Tip id="team">{t('tip.team')}</Tip>

      {coach && (
        <Sheet title={t('team.coach.title')}>
          <div class={styles.person}>
            <Portrait face={castFace(career, 'coach')} shirt={CAST_SHIRTS.coach} size="96px" />
            <div>
              <p class={styles.name}>{coach.name}</p>
              <p class={styles.soft}>{t('team.coach.line', { background: backgroundName(coach.background), temperament: temperamentName(coach.temperament) })}</p>
              <Bar label={t('team.coach.acuity')} value={coach.acuity} note={t('team.coach.acuity.note')} />
            </div>
          </div>
        </Sheet>
      )}

      <Sheet title={t('team.gym.title')}>
        <p class={styles.name}>{gym.name}</p>
        <p class={styles.soft}>{t('team.gym.place', { city: gym.city, country: nationalityName(gym.country) })}</p>
        <Bar label={t('team.gym.reputation')} value={gym.reputation} note={t('team.gym.reputation.note')} />
        <div class={styles.rows}>
          <FormRow
            label={t('team.gym.specialty')} prose
            value={t('team.gym.specialty.value', { name: specialtyName(gym.specialty), n: percent(balance.specialtyMultiplier - 1) })}
          />
          <FormRow label={t('team.gym.dues')} value={t('team.gym.dues.value', { money: formatMoney(gym.dues) })} />
        </div>
        <p class={styles.soft}>{t('team.gym.offer')}</p>
      </Sheet>

      <Sheet title={t('team.staff.title')}>
        <ul class={styles.list}>
          {STAFF_ROLES.map((role) => {
            const level = career.staff[role];
            const cost = staffCost(career.staff, role);
            const short = cost !== null && career.purse < cost;
            return (
              <li key={role} class={styles.item} data-role={role}>
                <p class={styles.itemHead}>
                  <strong>{t(`team.staff.${role}.name`)}</strong>
                  <Tag tone={level > 0 ? 'good' : 'plain'}>{t('team.staff.level', { n: formatNumber(level), max: formatNumber(levels) })}</Tag>
                </p>
                <p class={styles.soft}>{t(`team.staff.${role}.effect` as MessageKey, { n: STAFF_EFFECT[role] })}</p>
                <Button block disabled={cost === null || short} onClick={() => hire(role)} aria-label={cost === null ? undefined : `${t(`team.staff.${role}.name`)}: ${formatMoney(cost)}`}>
                  {cost === null
                    ? t('team.staff.max')
                    : t(short ? 'team.staff.short' : level > 0 ? 'team.staff.upgrade' : 'team.staff.hire', { cost: formatMoney(cost) })}
                </Button>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <Sheet title={t('team.sponsors.title')} caption={t('team.sponsors.caption', { used: formatNumber(career.deals.length), max: formatNumber(MAX_DEALS) })}>
        <ul class={styles.list}>
          {career.deals.map((deal) => {
            const sponsor = sponsorById(deal.id);
            return sponsor && (
              <li key={deal.id} class={`${styles.item} ${styles.active}`} data-deal={deal.id}>
                <p class={styles.itemHead}>
                  <strong>{sponsorName(deal.id)}</strong>
                  <Tag tone="good">{tn('team.sponsors.left', deal.fightsLeft)}</Tag>
                </p>
                <p class={styles.soft}>
                  {t('team.sponsors.active', { bonus: formatMoney(sponsor.bonus), condition: t(`content.condition.${sponsor.condition}`) })}
                </p>
              </li>
            );
          })}
          {offers.map((sponsor) => (
            <li key={sponsor.id} class={styles.item} data-sponsor={sponsor.id}>
              <strong>{sponsorName(sponsor.id)}</strong>
              <p class={styles.soft}>{t(`content.sponsor.${sponsor.id}.pitch` as MessageKey)}</p>
              <FormRow label={t('team.sponsors.signing')} value={formatMoney(sponsor.signing)} />
              <FormRow
                label={t('team.sponsors.bonus')} prose
                value={t('team.sponsors.active', { bonus: formatMoney(sponsor.bonus), condition: t(`content.condition.${sponsor.condition}`) })}
              />
              <FormRow label={t('team.sponsors.fights')} value={tn('common.fights', sponsor.fights)} prose />
              <Button block onClick={() => sign(sponsor.id)} aria-label={t('team.sponsors.sign.aria', { name: sponsorName(sponsor.id) })}>
                {t('team.sponsors.sign')}
              </Button>
            </li>
          ))}
        </ul>
        {offers.length === 0 && (
          <p class={styles.soft}>{t(career.deals.length >= MAX_DEALS ? 'team.sponsors.full' : 'team.sponsors.none')}</p>
        )}
      </Sheet>

      <Sheet title={t('team.life.title')}>
        <div class={styles.bars}>
          {(['trainingPartners', 'partner', 'sponsors'] as const).map((bar) => (
            <Bar
              key={bar} label={t(`life.bar.${bar}`)} value={career.lifeBars[bar]}
              tone={career.lifeBars[bar] < 40 ? 'warn' : 'default'} note={t(`team.life.${bar}`)}
            />
          ))}
        </div>
        <p class={styles.soft}>{t('team.life.hint')}</p>
      </Sheet>
    </Screen>
  );
}
