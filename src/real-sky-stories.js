// Date strings name calendar days. The scene clock advances independently of model time.
export const stories = [
  { id: 'today', label: '오늘의 혜성', description: '오늘의 행성과 혜성을 한눈에 봐요.' },
  { id: 'halley', label: '핼리의 한 바퀴', comet: '1P', start: '1986-02-09', end: '2061-07-28',
    speed: 365.25 * 3, pace: '3년/초', camera: 'full', description: '해왕성 너머까지 떠났다가 태양으로 돌아와요.' },
  { id: 'encke', label: '엥케의 근일점', comet: '2P', start: '2026-10-01', end: '2027-05-31',
    speed: 14, pace: '2주/초', camera: 'close', description: '태양 가까이에서 두 꼬리가 어떻게 달라질까요?' },
  { id: 'atlas', label: '3I/아틀라스가 지나간 길', comet: '3I', start: '2025-07-01', end: '2026-12-10',
    speed: 42, pace: '6주/초', camera: 'wide', description: '다른 별에서 찾아온 혜성의 열린 궤도를 봐요.' },
  { id: 'bopp', label: '헤일–밥이 다녀간 해', comet: 'C/1995 O1', start: '1996-06-01', end: '1998-01-31',
    speed: 30, pace: '1달/초', camera: 'close', description: '1997년 봄의 혜성을 따라가 봐요.' },
];
