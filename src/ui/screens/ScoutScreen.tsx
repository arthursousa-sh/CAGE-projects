// ScoutScreen.tsx — §16.3 row 10: the man on the offer, as well as this fighter
// can read him (§16.5), and the signature at the end of the page.

import { fidelityFor, tendenciesFor } from '../../career/identity';
import { offerInjury, opponentStreamIndex, slateFor } from '../../career/offers';
import { careerRng } from '../../career/seed';
import { plansFor } from '../../career/plans';
import { t } from '../../i18n';
import { archetypeName, descriptorLabel, planName, stanceName, weightClassName } from '../../i18n/content';
import { useCageStore } from '../../state/store';
import { OFFERS_ROUTE, parseScoutSlot } from '../../routes';
import { useHashRoute } from '../../router';
import { FaceOff } from '../portrait/FaceOff';
import { Button } from '../components/Button';
import { FormRow } from '../components/FormRow';
import { LinkButton } from '../components/LinkButton';
import { OfferCard } from '../components/OfferCard';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { signOffer } from './OffersScreen';
import styles from './ScoutScreen.module.css';

export function ScoutScreen() {
  const route = useHashRoute();
  const career = useCageStore((s) => s.career);
  const slot = parseScoutSlot(route);
  const player = career.player;
  const offer = slot === null ? undefined : slateFor(career).find((candidate) => candidate.slot === slot);
  if (!player) return null;

  const shell = { register: 'file' as const, id: 'scout-screen', back: { href: OFFERS_ROUTE, label: t('offers.title') }, eyebrow: t('scout.eyebrow') };
  // A slot the slate does not have this week (a title shot already taken, say).
  if (!offer) {
    return (
      <Screen {...shell} title={t('offers.none.title')}>
        <LinkButton to={OFFERS_ROUTE} variant="primary" block>{t('scout.backToSlate')}</LinkButton>
      </Screen>
    );
  }

  const { opponent } = offer;
  const iq = player.attributes.fightIQ;
  const tendencies = tendenciesFor(opponent, iq, careerRng(`${career.seed}:scout`, 'opponent', opponentStreamIndex(career.slate, offer.slot)));
  return (
    <Screen
      {...shell}
      title={opponent.name}
      action={(
        <Button variant="primary" block disabled={offerInjury(career, offer) !== null} onClick={() => signOffer(offer)}>
          {t('scout.accept')}
        </Button>
      )}
    >
      <FaceOff a={player} b={opponent} />
      <Sheet title={t('scout.readsAs')}>
        {tendencies.length === 0 ? <p>{t('scout.nothing')}</p> : (
          <ul class={styles.reads}>
            {tendencies.map((tendency) => (
              <li key={tendency.id}>
                <strong>{descriptorLabel(tendency.id)}</strong>
                <span>{t('scout.counter', { plan: planName(plansFor(tendency.id)[0]) })}</span>
              </li>
            ))}
          </ul>
        )}
        <p class={styles.note}>
          {t(fidelityFor(iq).falseTendencies > 0 ? 'scout.maybeWrong' : iq >= 70 ? 'scout.clear' : 'scout.unsure')}
        </p>
      </Sheet>
      <OfferCard offer={offer} player={player}>
        <FormRow label={t('scout.gym')} value={offer.gym.name} prose />
        <FormRow label={t('scout.style')} value={archetypeName(opponent.archetype)} prose />
        <FormRow label={t('scout.stance')} value={stanceName(opponent.stance)} prose />
        <FormRow label={t('scout.division')} value={weightClassName(opponent.weightClass)} prose />
      </OfferCard>
    </Screen>
  );
}
