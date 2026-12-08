import React from 'react';
import { BELT_CASE_CARDS } from './asteroid-belt-texts';
import { SOURCES } from './catalog';

export function BeltCaseCards({ view }: {view: 'worlds' | 'trojans' | 'deflect'}) {
  return <>{BELT_CASE_CARDS.filter(card => card.view === view).map(card => {
    const source = SOURCES[card.sourceId];
    return <section className="belt-card" key={card.id} data-testid={`belt-case-${card.id}`}>
      <h3>{card.title}</h3>
      {card.lines.map((line, index) => <p key={index}>{line}</p>)}
      <p className="belt-caption">{card.checkedOn}에 확인한 내용이에요. {source && <a href={source.url} target="_blank" rel="noreferrer">{source.provider} · {source.title}</a>}</p>
    </section>;
  })}</>;
}
