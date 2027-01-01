// OffersScreen.tsx — M10: the matchmaker's list. Two or three dated fights, a
// title shot when it has been earned, and the honest alternative of waiting.

import { acceptOffer, bookingBlock, offerInjury, slateFor, type Offer } from '../../career/offers';
import { balance } from '../../content';
import { formatNumber, t, tn } from '../../i18n';
import { bodyPartName } from '../../i18n/content';
import { useCageStore } from '../../state/store';
import { navigate } from '../../router';
import { CAMP_ROUTE, HUB_ROUTE, SCOUT_ROUTE } from '../../routes';
import { Button } from '../components/Button';
import { LinkButton } from '../components/LinkButton';
import { OfferCard } from '../components/OfferCard';
import { Screen } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Tip } from '../components/Tip';
import { play } from '../sound/play';
import styles from './OffersScreen.module.css';

/** Sign it and go to the camp: the one place a fight is booked from. */
export function signOffer(offer: Offer): void {
  const { career, setCareer } = useCageStore.getState();
  const next = acceptOffer(career, offer);
  if (next === career) return;
  play('stamp');
  setCareer(next);
  navigate(CAMP_ROUTE);
}

export function OffersScreen() {
  const career = useCageStore((s) => s.career);
  const player = career.player;
  if (!player) return null;

  const shell = { register: 'file' as const, id: 'offers-screen', back: { href: HUB_ROUTE, label: t('camp.back') }, eyebrow: t('offers.eyebrow', { week: formatNumber(career.week + 1) }) };

  if (career.booking) {
    const { opponent } = career.booking.offer;
    return (
      <Screen {...shell} title={t('offers.booked.title')}>
        <OfferCard offer={career.booking.offer} player={player} />
        <p>{t('offers.booked.body', { name: opponent.name })}</p>
        <div class={styles.only}><LinkButton to={CAMP_ROUTE} variant="primary" block>{t('offers.booked.camp')}</LinkButton></div>
      </Screen>
    );
  }

  const block = bookingBlock(career);
  if (block) {
    const capped = block.reason === 'fight-cap';
    return (
      <Screen {...shell} title={t('offers.title')}>
        <Sheet title={t('offers.none.title')}>
          <p>
            {block.reason === 'fight-cap'
              ? t('offers.cap.body', { fights: tn('common.fights', block.fights) })
              : t('offers.injury.body', { part: bodyPartName(block.injury.bodyPart) })}
          </p>
          <div class={styles.only}>
            <LinkButton to={capped ? '/card' : CAMP_ROUTE} variant="primary" block>
              {t(capped ? 'offers.careerCard' : 'offers.goCamp')}
            </LinkButton>
          </div>
        </Sheet>
      </Screen>
    );
  }

  return (
    <Screen {...shell} title={t('offers.title')}>
      <Tip id="offers">{t('tip.offers')}</Tip>
      {slateFor(career).map((offer) => {
        const injury = offerInjury(career, offer);
        return (
          <OfferCard key={`${career.slate}-${offer.slot}`} offer={offer} player={player}>
            {injury && <p class={styles.injured}>{t('offers.injured', { part: bodyPartName(injury.bodyPart) })}</p>}
            <div class={styles.actions}>
              <LinkButton to={`${SCOUT_ROUTE}/${offer.slot}`} block label={t('offers.scout.aria', { name: offer.opponent.name })}>
                {t('offers.scout')}
              </LinkButton>
              <Button
                variant="primary" block disabled={injury !== null} onClick={() => signOffer(offer)}
                aria-label={t('offers.accept.aria', { name: offer.opponent.name })}
              >
                {t('offers.accept')}
              </Button>
            </div>
          </OfferCard>
        );
      })}
      <div class={styles.pass}>
        <p>{t('offers.pass.hint', { n: formatNumber(balance.offers.declineHype) })}</p>
        <LinkButton to={CAMP_ROUTE} block>{t('offers.pass')}</LinkButton>
      </div>
    </Screen>
  );
}
