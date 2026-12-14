import { CropProfile } from '../types/circuit';

export const CROP_PRESETS: CropProfile[] = [
  {
    id: 'basil',
    name: '스위트 바질',
    emoji: '🌿',
    soilMoistureMin: 45,
    soilMoistureMax: 70,
    tempMinC: 18,
    tempMaxC: 28,
    lightPreference: '양지(강광)',
    researchNotes: '흙 겉면이 마르면 충분히 급수하되 과습 시 뿌리가 썩으므로 45~70% 수분을 유지합니다.',
  },
  {
    id: 'cherry-tomato',
    name: '방울토마토',
    emoji: '🍅',
    soilMoistureMin: 50,
    soilMoistureMax: 68,
    tempMinC: 20,
    tempMaxC: 27,
    lightPreference: '양지(강광)',
    researchNotes: '생육기에는 꾸준한 수분(50~68%)과 충분한 일조량이 필요하며 지나친 과습은 열과를 유발합니다.',
  },
  {
    id: 'succulent',
    name: '다육이 / 선인장',
    emoji: '🌵',
    soilMoistureMin: 15,
    soilMoistureMax: 35,
    tempMinC: 15,
    tempMaxC: 30,
    lightPreference: '양지(강광)',
    researchNotes: '건조한 환경에 강하며 과습에 매우 취약하므로 15% 이하로 말랐을 때만 소량 급수합니다.',
  },
  {
    id: 'strawberry',
    name: '딸기',
    emoji: '🍓',
    soilMoistureMin: 55,
    soilMoistureMax: 75,
    tempMinC: 15,
    tempMaxC: 24,
    lightPreference: '양지(강광)',
    researchNotes: '뿌리가 얕아 건조에 민감하므로 55~75%의 촉촉한 토양 수분과 서늘한 온도를 유지합니다.',
  },
  {
    id: 'lettuce',
    name: '상추 (엽채류)',
    emoji: '🥬',
    soilMoistureMin: 50,
    soilMoistureMax: 72,
    tempMinC: 15,
    tempMaxC: 22,
    lightPreference: '반양지(중광)',
    researchNotes: '잎이 연해 수분 증발이 빠르므로 50~72% 수분을 일정하게 공급해 주는 것이 좋습니다.',
  },
  {
    id: 'custom',
    name: '직접 입력 (나만의 작물)',
    emoji: '🌱',
    soilMoistureMin: 40,
    soilMoistureMax: 65,
    tempMinC: 18,
    tempMaxC: 26,
    lightPreference: '양지(강광)',
    researchNotes: '',
  },
];

/** Converts desired soil moisture % to approximate YL-69/FC-28 analogRead value */
export function moisturePercentToAnalogHint(percent: number): number {
  return Math.round(950 - (percent / 100) * 700);
}
