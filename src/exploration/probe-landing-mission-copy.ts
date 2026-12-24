import type { Mission } from './types';

export type ProbeLandingMissionId = 'landing-fuel'|'landing-atmosphere'|'landing-dock'|'landing-entry';
type Comparison = Mission & {
  id:ProbeLandingMissionId;
  key:'fuel'|'atmosphere'|'dock'|'entry';
  bodies:readonly [string,string];
  names:readonly [string,string];
  explanation:string;
  review:string;
};
export const PROBE_LANDING_MISSIONS:readonly Comparison[] = [
  {id:'landing-fuel',key:'fuel',title:'수성과 엔셀라두스 · 같은 엔진, 다른 연료',
    bodies:['mercury','enceladus'],names:['수성','엔셀라두스'],
    prompt:'두 곳에 같은 역추진 탐사선을 내려보내고 기록하세요. 낮은 궤도에서 출발할 때 연료의 몫과 마지막 150 m의 분사 시간을 비교해요.',
    options:['수성에서 더 많은 연료와 더 긴 분사 시간이 필요해요.','엔셀라두스에서 더 많은 연료와 더 긴 분사 시간이 필요해요.','같은 엔진이면 두 값도 같아요.'],
    answer:0,explanation:'수성은 엔셀라두스보다 중력이 강하고 낮은 궤도 속도도 커요. 이 모형에서 같은 엔진으로 내려오려면 더 많은 연료와 더 긴 분사가 필요해요.',
    review:'두 기록의 연료 비율과 분사 시간은 어느 곳에서 더 큰지 다시 견줘 보세요.'},
  {id:'landing-atmosphere',key:'atmosphere',title:'화성과 타이탄 · 공기가 돕는 착륙',
    bodies:['mars','titan'],names:['화성','타이탄'],
    prompt:'화성에서는 열 방패 → 낙하산 → 역추진, 타이탄에서는 열 방패 → 낙하산 순서로 내려보내고 기록하세요. 공기와 중력에 따라 낙하산의 도움은 어떻게 달라지나요?',
    options:['화성의 공기가 짙어 마지막 역추진이 필요 없어요.','화성은 공기가 옅어 역추진을 더 쓰고, 타이탄은 공기가 짙고 중력이 약해 낙하산으로 크게 감속해요.','공기의 밀도는 착륙 순서와 관계없어요.'],
    answer:1,explanation:'화성의 희박한 대기에서는 낙하산만으로 안전한 속도가 되지 않지만 타이탄의 짙은 공기와 약한 중력에서는 같은 낙하산으로도 느려져요. 타이탄은 마지막에 회전익으로 내려앉는 교육용 모형이에요.',
    review:'두 천체의 공기 밀도, 낙하산 뒤 속도, 역추진의 몫을 함께 살펴보세요.'},
  {id:'landing-dock',key:'dock',title:'포보스와 데이모스 · 떨어지고 튀는 시간',
    bodies:['phobos','deimos'],names:['포보스','데이모스'],
    prompt:'두 곳의 40 m 위에서 밀지 않고 살짝 놓아요. 떨어진 시간과 튄 시간을 각각 기록하고 비교하세요.',
    options:['데이모스에서 더 빨리 떨어지고 더 빨리 멈춰요.','데이모스에서 떨어지는 시간과 튀는 시간이 모두 더 길어요.','같은 높이라 두 시간도 항상 같아요.'],
    answer:1,explanation:'초기 높이와 속도가 같을 때 중력이 더 약한 데이모스에서는 떨어지는 시간이 길고, 이 교육용 튐 모형에서는 튀어 올라 머무는 시간도 길어요.',
    review:'두 기록의 떨어진 시간과 튄 시간을 모두 비교하세요. 같은 높이에서 가만히 놓은 기록이어야 해요.'},
  {id:'landing-entry',key:'entry',title:'목성과 토성 · 대기 진입의 감속',
    bodies:['jupiter','saturn'],names:['목성','토성'],
    prompt:'같은 대기 탐사정을 열 방패 → 낙하산 순서로 두 곳에 보내세요. 최대 감속과 낙하산에서 1 bar까지의 기록을 견줘 봐요.',
    options:['이 모형의 최대 감속은 목성이 더 크고, 토성은 낙하산을 편 뒤 1 bar에 닿기까지 더 오래 걸려요.','토성의 최대 감속이 더 크고 목성의 강하 시간이 더 길어요.','1 bar에는 우주선이 내려앉을 단단한 땅이 있어요.'],
    answer:0,explanation:'진입 속도가 큰 목성은 이 모형의 최대 감속도 커요. 토성은 낙하산을 편 뒤 1 bar까지 더 오래 내려가요. 1 bar는 압력 기준이며 단단한 땅이 아니에요.',
    review:'최대 감속과 낙하산을 편 뒤의 강하 시간을 함께 비교하세요. 1 bar는 단단한 지표가 아니에요.'},
];
