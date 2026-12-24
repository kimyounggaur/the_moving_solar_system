import { describe, expect, it } from 'vitest';
import { RULEBOOK_CHAPTERS } from '../rulebook/content';
import { RULEBOOK_SEARCH_FEATURES } from '../rulebook/search-catalog';
import { searchRulebook } from '../rulebook/search';
import { MISSIONS } from './missions';
import { INSTRUMENTS, OBSERVATION_BODY_BY_ID } from './catalog';
import { recommendedActivity, otherLessons } from './activity-routing';

type NativeBody = {
  id: string;
  cn: string;
  highlights?: readonly { id: string; title: string }[];
};

const nativeData = import.meta.glob<{
  BODIES: readonly NativeBody[];
  MOONS_MINOR: readonly NativeBody[];
  SHORTCUT_ORDER: readonly string[];
}>('../data.js', { eager: true })['../data.js'];

function destinations(query: string) {
  return searchRulebook(query).map(({ chapterId, sectionTitle }) => ({ chapterId, sectionTitle }));
}

describe('rulebook integrated search', () => {
  it.each([
    ['골디락스 영역', '공간에서 골디락스 영역 보기'],
    ['생명 가능 지대', '공간에서 골디락스 영역 보기'],
    ['생명가능지대', '공간에서 골디락스 영역 보기'],
    ['해비터블 존', '공간에서 골디락스 영역 보기'],
    ['Habitable Zone', '공간에서 골디락스 영역 보기'],
    ['햇빛 계기', '실제 비율과 햇빛 계기'],
    ['점선 벽', '실제 비율과 햇빛 계기'],
    ['자 보기', '실제 비율과 햇빛 계기'],
    ['행성 곁 규칙', '실제 비율과 햇빛 계기'],
  ])('finds the Goldilocks guide for "%s"', (query, sectionTitle) => {
    expect(searchRulebook(query)[0]).toMatchObject({chapterId: 'habitable-zone', sectionTitle, approximate: false});
  });
  it.each([
    ['오늘의 태양계', '오늘의 태양계 열기와 날짜 바꾸기'],
    ['실제 혜성', '오늘의 태양계 열기와 날짜 바꾸기'],
    ['오늘의 혜성 보기', '오늘의 태양계 열기와 날짜 바꾸기'],
    ['핼리 혜성', '핼리와 성간 혜성의 길 비교하기'],
    ['3I/ATLAS', '핼리와 성간 혜성의 길 비교하기'],
    ['Hale-Bopp', '핼리와 성간 혜성의 길 비교하기'],
    ['엥케', '관측 미션과 두 꼬리 비교하기'],
    ['거리와 꼬리', '관측 미션과 두 꼬리 비교하기'],
    ['C/2024 G3', '사라진 혜성과 위치의 정확도'],
    ['JPL Horizons', '사라진 혜성과 위치의 정확도'],
  ])('finds the real sky lesson for "%s"', (query, sectionTitle) => {
    expect(searchRulebook(query)[0]).toMatchObject({ chapterId: 'real-sky', sectionTitle, approximate: false });
  });
  it('indexes documented features at real, existing guide destinations', () => {
    expect(RULEBOOK_SEARCH_FEATURES.length).toBeGreaterThanOrEqual(100);
    expect(new Set(RULEBOOK_SEARCH_FEATURES.map(feature => feature.id)).size)
      .toBe(RULEBOOK_SEARCH_FEATURES.length);
    for (const feature of RULEBOOK_SEARCH_FEATURES) {
      expect(feature.label.trim(), feature.id).not.toBe('');
      const chapter = RULEBOOK_CHAPTERS.find(item => item.id === feature.chapterId);
      expect(chapter, feature.id).toBeDefined();
      expect(chapter?.sections.some(section => section.title === feature.sectionTitle), feature.id).toBe(true);
    }
    expect(new Set(RULEBOOK_SEARCH_FEATURES.map(feature => feature.chapterId)))
      .toEqual(new Set(RULEBOOK_CHAPTERS.map(chapter => chapter.id)));
  });

  it('keeps every existing guide section searchable by its title', () => {
    const missing = RULEBOOK_CHAPTERS.flatMap(chapter => chapter.sections
      .filter(section => !searchRulebook(section.title).some(result =>
        result.chapterId === chapter.id && result.sectionTitle === section.title))
      .map(section => `${chapter.id}/${section.title}`));
    expect(missing).toEqual([]);
  });

  it.each(RULEBOOK_CHAPTERS.map(chapter=>chapter.id))('finds every indexed label, alias and shortcut in %s', chapterId => {
    const missing: string[] = [];
    // Several features intentionally share aliases. Search each distinct literal
    // once, then still verify every feature-to-section pair separately.
    const resultsByQuery = new Map<string, ReturnType<typeof searchRulebook>>();
    for (const feature of RULEBOOK_SEARCH_FEATURES.filter(feature=>feature.chapterId===chapterId)) {
      for (const query of new Set([feature.label, ...(feature.aliases ?? []), ...(feature.shortcuts ?? [])])) {
        let results = resultsByQuery.get(query);
        if (!results) {
          results = searchRulebook(query);
          resultsByQuery.set(query, results);
        }
        const hit = results.find(result =>
          result.chapterId === feature.chapterId && result.sectionTitle === feature.sectionTitle);
        if (!hit) missing.push(`${feature.id}: "${query}" → ${feature.chapterId}/${feature.sectionTitle}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it.each([
    ['워프', 'kuiper-navigation'],
    ['WARP', 'kuiper-navigation'],
    ['카이퍼벨트', 'kuiper-navigation'],
    ['아로코스 목표 지정', 'kuiper-navigation'],
    ['카이퍼 입구', 'kuiper-navigation'],
    ['Arrokoth', 'kuiper-navigation'],
    ['Shift+1', 'flight'],
    ['Shift + 1', 'flight'],
    ['ＳＨＩＦＴ＋１', 'flight'],
    ['I', 'flight'],
    ['시프트 1', 'flight'],
    ['방향키 수동 조종', 'flight'],
    ['플레어', 'sun-earth'],
    ['자력계', 'field-tools'],
    ['분광기', 'optical-tools'],
    ['Enceladus', 'icy-moons'],
    ['동주기 자전', 'moon-phases'],
    ['화성의 계절', 'mars-seasons'],
    ['화성 극관', 'mars-seasons'],
    ['목성 오로라', 'jupiter-lesson'],
    ['공전 정지', 'flight'],
  ])('finds "%s" in %s', (query, chapterId) => {
    expect(searchRulebook(query).some(result => result.chapterId === chapterId)).toBe(true);
  });

  it.each([
    ['포보스', '포보스에 직접 접근하기'],
    ['Phobos', '포보스에 직접 접근하기'],
    ['ＰＨＯＢＯＳ', '포보스에 직접 접근하기'],
    ['화성의 위성', '포보스에 직접 접근하기'],
    ['포보스 목표 지정', '포보스에 직접 접근하기'],
    ['스틱니', '스틱니 충돌구 촬영하기'],
    ['Stickney', '스틱니 충돌구 촬영하기'],
    ['충돌구 촬영', '스틱니 충돌구 촬영하기'],
    ['포보스 사진', '스틱니 충돌구 촬영하기'],
    ['서쪽에서 뜨는 달', '포보스는 왜 서쪽에서 뜰까?'],
    ['데이모스와 비교', '포보스는 왜 서쪽에서 뜰까?'],
    ['동쪽에서 뜨는 위성', '포보스는 왜 서쪽에서 뜰까?'],
    ['포보스 태양면 통과', '태양 앞을 지나는 포보스'],
    ['일면통과', '태양 앞을 지나는 포보스'],
    ['화성 일식', '태양 앞을 지나는 포보스'],
  ])('ranks Phobos query "%s" at the exact section', (query, sectionTitle) => {
    const [first] = searchRulebook(query);
    expect(first).toMatchObject({
      chapterId: 'phobos-exploration',
      sectionTitle,
      approximate: false,
    });
    expect(first.matchedFeatures.length).toBeGreaterThan(0);
  });

  it.each([
    ['데이모스', '데이모스에 직접 접근하기'],
    ['Deimos', '데이모스에 직접 접근하기'],
    ['deimos', '데이모스에 직접 접근하기'],
    ['ＤＥＩＭＯＳ', '데이모스에 직접 접근하기'],
    ['화성의 바깥 위성', '데이모스에 직접 접근하기'],
    ['데이모스 목표 지정', '데이모스에 직접 접근하기'],
    ['데이모스 촬영', '화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],
    ['화성 가장자리', '화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],
    ['화성 배경 사진', '화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],
    ['데이모스 일지', '화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기'],
    ['같은 지형 다른 빛', '조명 전환과 실제 관측 사진 비교'],
    ['데이모스 그림자', '조명 전환과 실제 관측 사진 비교'],
    ['하이라이즈', '조명 전환과 실제 관측 사진 비교'],
    ['HiRISE', '조명 전환과 실제 관측 사진 비교'],
    ['한 솔 뒤', '같은 시각의 하늘과 두 위성 비교'],
    ['같은 현지 시각', '같은 시각의 하늘과 두 위성 비교'],
    ['데이모스 뜨는 방향', '같은 시각의 하늘과 두 위성 비교'],
    ['화성의 두 달', '같은 시각의 하늘과 두 위성 비교'],
  ])('ranks Deimos query "%s" at the exact section', (query, sectionTitle) => {
    const [first] = searchRulebook(query);
    expect(first).toMatchObject({ chapterId: 'deimos-exploration', sectionTitle, approximate: false });
    expect(first.matchedFeatures.length).toBeGreaterThan(0);
  });

  it.each([
    ['착륙', '달 따라가기와 착륙하기'],
    ['달착륙', '달 따라가기와 착륙하기'],
    ['고요의 바다', '달 따라가기와 착륙하기'],
    ['자동 착륙', '분사로 속도 줄이기와 자동 착륙'],
    ['A', '분사로 속도 줄이기와 자동 착륙'],
    ['안전장치', '분사로 속도 줄이기와 자동 착륙'],
    ['하늘 보기', '달에서 본 지구와 두 공의 낙하 실험'],
    ['달 낙하 실험', '달에서 본 지구와 두 공의 낙하 실험'],
    ['착륙수첩', '사진과 착륙 수첩, 이륙'],
    ['이륙', '사진과 착륙 수첩, 이륙'],
  ])('ranks the lunar landing guide for "%s"', (query, sectionTitle) => {
    expect(searchRulebook(query)[0]).toMatchObject({ chapterId: 'moon-landing', sectionTitle, approximate: false });
  });

  it('preserves the pre-existing two-moon guide alongside Deimos-specific navigation', () => {
    expect(destinations('화성의 위성')).toEqual(expect.arrayContaining([
      {chapterId:'phobos-exploration',sectionTitle:'포보스에 직접 접근하기'},
      {chapterId:'deimos-exploration',sectionTitle:'데이모스에 직접 접근하기'},
    ]));
    for (const query of ['데이모스','Deimos']) {
      expect(destinations(query)).toEqual(expect.arrayContaining([
        {chapterId:'phobos-exploration',sectionTitle:'포보스는 왜 서쪽에서 뜰까?'},
        {chapterId:'deimos-exploration',sectionTitle:'데이모스에 직접 접근하기'},
      ]));
    }
    expect(destinations('화성의 두 달')).toEqual(expect.arrayContaining([
      {chapterId:'phobos-exploration',sectionTitle:'포보스는 왜 서쪽에서 뜰까?'},
      {chapterId:'deimos-exploration',sectionTitle:'같은 시각의 하늘과 두 위성 비교'},
    ]));
  });

  it('ranks the exact Warp feature and guide section ahead of incidental mentions', () => {
    const results = searchRulebook('워프');
    expect(results[0]).toMatchObject({
      chapterId: 'kuiper-navigation',
      sectionTitle: '카이퍼 벨트 입구까지 워프',
    });
    expect(results[0].matchedFeatures.length).toBeGreaterThan(0);
    expect(destinations('warp')[0]).toEqual(destinations('워프')[0]);
  });

  it('combines terms without duplicating guide sections and returns valid result indices', () => {
    const results = searchRulebook('화성 극관');
    expect(results.length).toBeGreaterThan(0);
    expect(new Set(results.map(item => `${item.chapterId}/${item.sectionTitle}`)).size).toBe(results.length);
    for (const item of results) {
      const chapter = RULEBOOK_CHAPTERS[item.chapterIndex];
      expect(chapter.id).toBe(item.chapterId);
      expect(chapter.title).toBe(item.chapterTitle);
      expect(chapter.sections[item.sectionIndex].title).toBe(item.sectionTitle);
      expect(Number.isFinite(item.score)).toBe(true);
    }
    expect(searchRulebook('워프 xyz_없는_검색_0123456789')).toEqual([]);
  });

  it('finds every current instrument, observation body, location and classroom entry', () => {
    const queries = INSTRUMENTS.map(instrument => instrument.name);
    const chapters = { optical: 'optical-tools', thermal: 'optical-tools', radar: 'optical-tools',
      spectrometer: 'optical-tools', magnetometer: 'field-tools', particle: 'field-tools', gravity: 'field-tools' };
    for (const instrument of INSTRUMENTS) {
      expect(searchRulebook(instrument.name).some(result =>
        result.chapterId === chapters[instrument.id] && result.matchedFeatures.includes(instrument.name)),
      instrument.name).toBe(true);
    }
    for (const body of Object.values(OBSERVATION_BODY_BY_ID)) {
      queries.push(body.name);
      for (const feature of body.features) queries.push(`${body.name} ${feature.name}`);
      const recommended = recommendedActivity(body.id);
      if (recommended) queries.push(recommended.label);
      for (const lesson of otherLessons(body.id)) queries.push(lesson.label);
    }
    expect(queries.filter(query => !searchRulebook(query).some(result => result.matchedFeatures.length > 0))).toEqual([]);
  });

  it('covers actual native body names and every available body highlight', () => {
    const nativeBodies = [...nativeData.BODIES, ...nativeData.MOONS_MINOR];
    const queries = nativeBodies.flatMap(body => [
      body.cn, ...(body.highlights ?? []).map(highlight => `${body.cn} ${highlight.title}`),
    ]);
    const missing = queries.filter(query => !searchRulebook(query).some(result => result.matchedFeatures.length > 0));
    expect(missing).toEqual([]);
    for (const [index, bodyId] of nativeData.SHORTCUT_ORDER.entries()) {
      const body = nativeBodies.find(item => item.id === bodyId);
      expect(body, bodyId).toBeDefined();
      const key = (index + 1) % 10;
      const query = index < 4 ? `Shift+${key}` : String(key);
      const results = searchRulebook(query);
      expect(results.some(result => result.chapterId === 'flight'), query).toBe(true);
      expect(results.some(result => result.matchedFeatures.some(label => label.includes(body!.cn))), query).toBe(true);
    }
  });

  it('offers a clearly marked close spelling only when literal lookup has no hits', () => {
    expect(searchRulebook('WARP')[0].approximate).toBe(false);
    const suggestions = searchRulebook('WARPP');
    expect(suggestions[0]).toMatchObject({chapterId: 'kuiper-navigation', approximate: true});
    expect(suggestions.every(result => result.approximate)).toBe(true);
  });

  it('keeps all thirty-six actual mission names discoverable', () => {
    expect(MISSIONS).toHaveLength(36);
    for (const mission of MISSIONS) {
      expect(searchRulebook(mission.title).some(result => result.chapterId === 'missions'), mission.title).toBe(true);
    }
  });

  it.each([
    ['탐사선 내려보내기','도착부터 착륙 계획 세우기'],
    ['탐사선 착륙 계획','도착부터 착륙 계획 세우기'],
    ['탐사정 착륙 계획','도착부터 착륙 계획 세우기'],
    ['착륙 계획','도착부터 착륙 계획 세우기'],
    ['대기 제동','네 가지 착륙·강하 방식'],
    ['저중력 접안','네 가지 착륙·강하 방식'],
    ['1 bar','네 가지 착륙·강하 방식'],
    ['열 방패','도구 순서 직접 고르기와 예행연습'],
    ['parachute','도구 순서 직접 고르기와 예행연습'],
    ['감속의 몫','감속 장면과 착륙 기록 읽기'],
    ['탐사선에 다시 연결','착륙 수첩과 탐사선에 다시 연결하기'],
    ['3D 없이 보기','착륙 수첩과 탐사선에 다시 연결하기'],
    ['견주기 미션','견주기 미션 · 두 천체의 착륙 조건 비교'],
  ])('ranks the probe landing guide for "%s"',(query,sectionTitle)=>{
    expect(searchRulebook(query)[0]).toMatchObject({chapterId:'probe-landing',sectionTitle,approximate:false});
  });

  it('finds all four landing comparison mission titles and preserves mission numbers 33–36',()=>{
    expect(MISSIONS.slice(32).map(m=>m.id)).toEqual(['landing-fuel','landing-atmosphere','landing-dock','landing-entry']);
    for(let n=33;n<=36;n++){
      for(const query of ['미션 '+n,MISSIONS[n-1].title])expect(searchRulebook(query)[0]).toMatchObject({
        chapterId:'probe-landing',sectionTitle:'견주기 미션 · 두 천체의 착륙 조건 비교',approximate:false,
      });
    }
  });

  it.each(['소행성대','커크우드 틈','트로이 소행성','라그랑주점','DART','아포피스','세레스'])(
    'finds the asteroid belt chapter for "%s"',
    query=>expect(destinations(query).some(result=>result.chapterId==='asteroid-belt')).toBe(true),
  );
  it.each([
    ['목성계','세 위성의 박자'],
    ['갈릴레이 위성','세 위성의 박자'],
    ['뢰머','빛이 오는 시간'],
    ['편평도','납작한 목성'],
    ['목성의 고리','숨은 고리 찾기'],
    ['메티스','숨은 고리 찾기'],
    ['Laplace resonance','세 위성의 박자'],
    ['그림자 길잡이','빛이 오는 시간'],
    ['목성 대적점 보기','목성의 하루 재기'],
    ['목성 고리 보기','숨은 고리 찾기'],
  ])('finds the Jovian chapter for "%s"', (query,sectionTitle)=>{
    expect(destinations(query)).toContainEqual({chapterId:'jupiter-system',sectionTitle});
  });
  it.each(['차등 자전','차등자전','differential rotation'])('ranks Jovian cloud rotation for "%s"',query=>{
    expect(searchRulebook(query)[0]).toMatchObject({chapterId:'jupiter-system',sectionTitle:'목성의 하루 재기',approximate:false});
  });
  it('finds mission 18–22 while retaining established mission numbers',()=>{
    for (let n=18;n<=22;n++) expect(destinations('미션 '+n)[0]).toEqual({chapterId:'missions',sectionTitle:'미션 18~22 · 목성계'});
    expect(destinations('미션 9')[0]).toEqual({chapterId:'missions',sectionTitle:'미션 7~9 · 압력, 타이탄, 오로라'});
    expect(destinations('미션 16')[0]).toEqual({chapterId:'missions',sectionTitle:'미션 13~17 · 소행성대'});
  });
  it('preserves current resonance and NASA results alongside asteroid lessons',()=>{
    expect(destinations('궤도 공명').map(result=>result.chapterId)).toEqual(expect.arrayContaining(['kuiper-navigation','asteroid-belt']));
    expect(destinations('베스타').map(result=>result.chapterId)).toContain('asteroid-belt');
    if(import.meta.env.VITE_NASA_REMASTER_ENABLED!=='0')expect(destinations('베스타').map(result=>result.chapterId)).toContain('nasa-observation');
  });

  it.each(['', '  ', '오르트 구름', 'Oort cloud', 'xyz_없는_검색_0123456789', '?!...'])(
    'returns no unrelated section for "%s"',
    query => expect(searchRulebook(query)).toEqual([]),
  );
});

it.each(['미션 23','미션 24','미션 25'])('finds the new observation guide for %s', query => {
  expect(searchRulebook(query)[0]).toMatchObject({chapterId:'missions', sectionTitle:'미션 23~25 · 오늘의 태양계'});
});

it('keeps the Venus lesson at 26 and opens the five comparison missions from search',()=>{
  expect(MISSIONS[25].id).toBe('venus-three-layers');
  for(let n=27;n<=31;n++)expect(searchRulebook('미션 '+n)[0]).toMatchObject({chapterId:'missions',sectionTitle:'미션 27~31 · 천체별 표면 실험'});
  expect(searchRulebook('표면 탐사 목록')[0].chapterId).toBe('surface-expeditions');
});

it('finds the new comet escort activity and mission 32 without changing older mission numbers',()=>{
  expect(searchRulebook('혜성 곁 임무')[0]).toMatchObject({chapterId:'rings-comet',sectionTitle:'혜성 곁 임무 · 혜성 길동무'});
  expect(searchRulebook('미션 32')[0]).toMatchObject({chapterId:'missions',sectionTitle:'미션 32 · 혜성 길동무'});
});
