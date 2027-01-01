// CampScreen.tsx — M10: the weeks between signing and the fight. One route, four
// faces: plan the week, spar it if a hard session was picked, read what it did,
// and on fight week step on the scale and walk out.
//
// Everything that changes the career happens in one call (`resolveWeek`), so the
// countdown, the bars and the slate cannot disagree about how many weeks went by.

import { useEffect, useState } from 'preact/hooks';
import type { SessionId } from '../../career/camp';
import { isFightWeek } from '../../career/offers';
import { resolveWeek, type WeekReport } from '../../career/week';
import { scrollToTop } from '../../router';
import { useCageStore } from '../../state/store';
import { play } from '../sound/play';
import { Drill } from './camp/Drill';
import { FightWeek } from './camp/FightWeek';
import { WeekPlan } from './camp/WeekPlan';
import { WeekResult } from './camp/WeekResult';

export function CampScreen() {
  const career = useCageStore((s) => s.career);
  const setCareer = useCageStore((s) => s.setCareer);
  const [plan, setPlan] = useState<SessionId[]>([]);
  const [drilling, setDrilling] = useState(false);
  const [report, setReport] = useState<WeekReport | null>(null);

  const face = report ? 'report' : drilling ? 'drill' : 'plan';
  useEffect(scrollToTop, [face]);

  if (!career.player) return null;

  function close(performance = 0) {
    const week = resolveWeek(career, plan, performance);
    play('stamp');
    setCareer(week.career);
    setReport(week.report);
    setDrilling(false);
    setPlan([]);
  }

  if (report) return <WeekResult report={report} onNext={() => setReport(null)} />;
  if (isFightWeek(career)) return <FightWeek />;
  if (drilling) return <Drill onDone={close} />;
  return (
    <WeekPlan
      plan={plan}
      onPlan={setPlan}
      onClose={() => (plan.includes('sparring') ? setDrilling(true) : close())}
    />
  );
}
