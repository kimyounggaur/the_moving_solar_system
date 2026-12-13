import { dateJD, isoDate, isVisible, recentOpacity } from './real-orbits/calendar.js';
import { kstParts } from './real-orbits/scene-clock.js';
import { nearestSet, stateAt } from './real-orbits/ephemeris.js';
import { activity } from './real-orbits/comet-look.js';
import './real-sky-lessons.css';

const bodyId = body => body.id || body.n;
const nameOf = body => body.ko || body.name || body.n;
const au = r => r.toFixed(2) + ' AU';

// Always compare the visible population on one calendar day. The displayed
// distance, never the projected distance in pixels, determines the extremes.
function extremes(data, jd) {
  let near, far;
  const bodies = recentOpacity(jd, data.epochJD) > 0
    ? [...data.featured, ...data.recent] : data.featured;
  for (const body of bodies) {
    if (!isVisible(body, jd)) continue;
    const { r } = stateAt(body, jd);
    if (!near || r < near.r) near = { body, r };
    if (!far || r > far.r) far = { body, r };
  }
  return [near, far];
}

const names = ['핼리', '거리와 꼬리', '성간 혜성', '사라진 혜성', '두 꼬리'];
function element(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function button(label, action, cls) {
  const control = element('button', label, cls);
  control.type = 'button';
  control.onclick = action;
  return control;
}

// These exercises belong to the current sky view. The records of the two
// sightings live only as long as this observation, just like the clock.
export function createRealSkyLessons({ host, data, getDate, getSelected, select, scene, setDate }) {
  const dialog = element('dialog');
  dialog.id = 'rs-mission-dialog';
  dialog.setAttribute('aria-labelledby', 'rs-mission-heading');
  const heading = element('h2', '관측 미션');
  heading.id = 'rs-mission-heading';
  const count = element('span');
  const dismiss = button('닫기', () => dialog.close());
  const header = element('header');
  header.append(heading, count, dismiss);
  const nav = element('nav');
  nav.setAttribute('aria-label', '오늘의 태양계 관측 미션');
  const body = element('section');
  dialog.append(header, nav, body);
  host.append(dialog);

  const done = new Set();
  let index = 0, pairJD, pair, pending;
  const records = new Set();
  const tabs = names.map((title, i) => button(title, () => show(i)));
  nav.append(...tabs);
  const byId = id => data.featured.find(b => b.id === id);
  function progress() {
    count.textContent = done.size + ' / ' + names.length + ' 완료';
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-current', index === i ? 'step' : 'false');
      tab.textContent = (done.has(i) ? '✓ ' : '') + names[i];
    });
  }
  function observe(label, action) {
    return button(label, () => {
      dialog.close();
      action();
    }, 'rsm-view');
  }
  function quiz(question, labels, correct, explanation, hint) {
    const answers = element('div', undefined, 'rsm-answers');
    const feedback = element('p');
    feedback.setAttribute('role', 'status');
    const next = button('다음 미션', () => {
      const target = names.findIndex((_, i) => !done.has(i));
      if (target < 0) dialog.close();
      else { show(target); tabs[target].focus(); }
    }, 'rsm-next');
    const finish = () => {
      feedback.textContent = '정답이에요. ' + explanation;
      feedback.className = 'rsm-pass';
      next.hidden = false;
      if (done.size === names.length) next.textContent = '다섯 미션 완료 · 지도로';
      for (const [i, answer] of [...answers.children].entries()) {
        answer.disabled = true;
        if (i === correct) answer.className = 'rsm-pass';
      }
    };
    next.hidden = true;
    labels.forEach((label, i) => answers.append(button(label, () => {
      if (i !== correct) {
        feedback.textContent = hint;
        feedback.scrollIntoView({ block: 'nearest' });
        return;
      }
      done.add(index);
      progress();
      finish();
      next.focus();
    })));
    body.append(element('h4', question), answers, feedback, next);
    if (done.has(index)) finish();
  }
  function compare(jd) {
    if (pairJD !== jd) {
      pairJD = jd;
      records.clear();
      pending = null;
      pair = extremes(data, jd);
      done.delete(1);
    }
    if (pending && pending === getSelected()) records.add(pending);
    pending = null;
    const [near, far] = pair;
    body.append(element('h3', '태양에서 가장 가까운 혜성과 가장 먼 혜성'),
      element('p', isoDate(jd) + ' 지도에 있는 혜성끼리 비교해요. 아래에서 하나씩 골라 꼬리를 살핀 뒤 관측 미션을 다시 열면 기록돼요. 날짜를 바꾸면 두 기록을 새로 모아요.'));
    const group = element('div', undefined, 'rsm-pair');
    pair.forEach(({ body: comet, r }, i) => {
      const id = bodyId(comet);
      const action = observe((i ? '먼 혜성' : '가까운 혜성') + (records.has(id) ? '  ✓ 기록' : ''), () => {
        pending = id;
        setDate(jd);
        select(id);
      });
      action.append(element('strong', nameOf(comet)), element('span', au(r)));
      group.append(action);
    });
    body.append(group);
    if (records.size < 2) return;
    const different = activity(near.r) > activity(far.r);
    quiz('이 모형에서 꼬리 활동이 더 강한 쪽은 어디일까요?',
      ['가까운 혜성', '먼 혜성', '두 혜성이 같아요'], different ? 0 : 2,
      '이 화면에서는 태양에 3 AU보다 가까워지면 활동이 커지고 1 AU 안쪽에서는 최대가 돼요. 실제 밝기는 얼음의 양과 종류에도 달려 있어요.',
      '두 기록의 태양 거리를 살펴보세요. 3 AU 이상에서는 둘 다 꼬리가 사라져요.');
  }
  function show(i) {
    index = i;
    body.replaceChildren();
    if (i === 0) {
      const today = dateJD(kstParts(Date.now()).date);
      const halley = stateAt(byId('1P'), today);
      const neptune = stateAt(data.planets.find(b => b.id === 'neptune'), today);
      body.append(element('h3', '핼리는 지금 어디에 있을까요?'),
        element('p', isoDate(today) + '에 태양에서 핼리까지는 ' + au(halley.r) + ', 해왕성까지는 ' + au(neptune.r) + '예요. 1 AU는 지구와 태양 사이의 평균 거리에 가까워요.'),
        observe('오늘 핼리 찾기', () => { setDate(today); select('1P'); }),
        observe('핼리의 한 바퀴', () => scene('halley')));
      quiz('오늘 태양에서 더 먼 쪽은 어디일까요?', ['해왕성', '핼리'], halley.r > neptune.r ? 1 : 0,
        '핼리는 길쭉한 궤도를 돌아요. 1986년과 2061년에는 태양 가까이 와요.',
        'AU로 표시한 거리 중 더 큰 수를 찾아보세요.');
    } else if (i === 1) {
      compare(dateJD(isoDate(getDate())));
    } else if (i === 2) {
      const e = nearestSet(byId('3I'), dateJD('2025-10-29'))[2];
      body.append(element('h3', '3I/아틀라스의 길을 따라가 봐요'),
        element('p', '다른 별 사이를 여행하던 3I/아틀라스가 태양계를 지나갔어요. 근일점 무렵 궤도의 이심률은 약 ' + e.toFixed(1) + '이에요. 1보다 훨씬 커서 태양에서 멀어지는 두 갈래가 이어지지 않아요.'),
        observe('3I/아틀라스가 지나간 길', () => scene('atlas')),
        observe('핼리와 견주기', () => scene('halley')));
      quiz('핼리처럼 같은 길을 따라 다시 돌아올까요?', ['한 바퀴 돌아와요', '태양계 밖으로 떠나요'], 1,
        '3I/아틀라스의 길은 열린 쌍곡선이에요. 핼리의 타원은 닫혀 있어요.',
        '화면에서 길의 양끝이 이어지는지 살펴보세요.');
    } else if (i === 3) {
      const gone = data.featured.find(b => b.gone && /2024 G3/.test(b.name || b.id));
      body.append(element('h3', '이름은 남았는데 핵은 어디 갔을까요?'),
        element('p', 'C/2026 A1 (MAPS)은 태양에 가까이 다가가다 부서졌어요. 예전 궤도 값으로 계속 위치를 계산할 수 있어도 이 지도에서는 뺐어요. 또 다른 사례인 C/2024 G3의 핵도 2025년 1월에 부서졌어요.'));
      if (gone) {
        for (const [label, iso] of [['붕괴 전 · 1월 12일', '2025-01-12'], ['붕괴 후 · 1월 25일', '2025-01-25']]) {
          body.append(observe(label, () => { setDate(dateJD(iso)); select(gone.id); }));
        }
      }
      quiz('혜성 목록을 읽을 때 어떤 정보가 더 필요할까요?', ['마지막 관측일과 붕괴 소식', '혜성 이름의 글자 수'], 0,
        '계산으로 얻은 자리와 관측에서 실제로 확인한 천체를 구별해요.',
        '근일점을 지난 뒤에도 핵이 관측됐는지 확인해 보세요.');
    } else {
      body.append(element('h3', '태양에서 멀어지는 엥케를 지켜봐요'),
        element('p', '학습용 혜성의 ‘혜성의 두 꼬리’에서 배운 방향을 확인해 보세요. 엥케가 근일점을 지날 때 태양과 푸른 꼬리를 함께 살펴봐요.'),
        observe('엥케의 근일점', () => scene('encke')));
      quiz('혜성이 멀어질 때 이온 꼬리는 어디를 향할까요?', ['항상 혜성이 지나온 쪽', '태양의 반대쪽'], 1,
        '태양풍이 이온을 밀어내요. 먼지 꼬리는 먼지가 떠날 때의 운동과 햇빛의 압력 때문에 휘어져요.',
        '혜성의 진행 방향과 태양풍이 부는 방향을 따로 살펴보세요.');
    }
    progress();
    body.scrollTop = 0;
  }
  return {
    open() {
      show(index);
      if (!dialog.open) dialog.showModal();
      tabs[index].focus({ preventScroll: true });
    },
    dispose() {
      if (dialog.open) dialog.close();
      dialog.remove();
    },
  };
}
