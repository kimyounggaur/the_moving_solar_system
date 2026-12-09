import { JOVIAN_CASE_CARDS, JOVIAN_TEXT } from './jupiter-system-texts';
import { SOURCES } from './catalog';
import type { JovianLessonView } from './jupiter-system-routing';
import { JovianScienceCard } from './jupiterSystemSvg';

export function JovianCaseCards({view}: {view: JovianLessonView}) {
  const cards = JOVIAN_CASE_CARDS.filter(card => card.view === view);
  if (!cards.length) return null;
  return <JovianScienceCard title={JOVIAN_TEXT.frame.cases}>
    {cards.map(card => {
      const source = SOURCES[card.sourceId];
      return <article className="jovian-card" key={card.id} data-testid={'jovian-case-'+card.id}>
        <h3>{card.title}</h3>
        {card.lines.map(line => <p key={line}>{line}</p>)}
        <p className="jovian-caption">{JOVIAN_TEXT.frame.caseChecked(card.checkedOn)}{' '}
          {source && <a href={source.url} target="_blank" rel="noreferrer">{source.provider} · {source.title}</a>}
        </p>
      </article>;
    })}
  </JovianScienceCard>;
}
