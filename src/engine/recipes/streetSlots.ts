import type {
  ArchetypePalette,
  CameraPreset,
  CameraPresetName,
  EngineArchetypeId,
  PaletteVariantId,
  ShopLevel,
} from '../types';

/** 單街 6 槽位世界座標配置（沿 X 軸展開，間距 3.25 格留出巷弄呼吸與跨巷暖串燈空間） */
export const STREET_SLOT_POSITIONS: ReadonlyArray<[number, number, number]> = [
  [-8.0, 0, -0.85],
  [-4.75, 0, -0.85],
  [-1.5, 0, -0.85],
  [1.75, 0, -0.85],
  [5.0, 0, -0.85],
  [8.25, 0, -0.85],
];

/** 固定免費「街角公佈欄」位置（位於街道左起點人行道內側） */
export const BULLETIN_BOARD_POSITION: [number, number, number] = [-9.95, 0, 0.58];

type Vec3Tuple = readonly [number, number, number];

/** 4 件全街公共小物槽位（完全避開 6 間店鋪正面視線） */
export const PUBLIC_PROP_POSITIONS: {
  lamps: readonly [Vec3Tuple, Vec3Tuple, Vec3Tuple];
  bench: Vec3Tuple;
  catShelter: Vec3Tuple;
  vending: Vec3Tuple;
} = {
  /** 5 次點燈：復古街角路燈組 */
  lamps: [
    [-6.32, 0, 1.42],
    [0.18, 0, 1.42],
    [6.68, 0, 1.42],
  ],
  /** 15 次點燈：街角木質長椅 */
  bench: [-3.12, 0, 1.15],
  /** 35 次點燈：避雨打盹橘貓預設躲雨屋簷處 */
  catShelter: [-3.15, 0, -0.08],
  /** 70 次點燈：台式復古暖光自動販賣機 */
  vending: [3.38, 0, -0.32],
};

/** 預埋相機預設（含 Phase 3 原生桌面 Widget 快照預設 widgetSnapshot） */
export const CAMERA_PRESETS: Record<CameraPresetName, CameraPreset> = {
  overview: {
    mode: 'overview',
    frustumSize: 4.15,
    minHalfWidth: 3.85,
    panMin: -9.8,
    panMax: 9.2,
  },
  closeup: {
    mode: 'closeup',
    frustumSize: 2.35,
    minHalfWidth: 2.15,
    panMin: -10.2,
    panMax: 9.4,
  },
  widgetSnapshot: {
    mode: 'widgetSnapshot',
    frustumSize: 3.85,
    minHalfWidth: 5.95,
    panMin: -9.8,
    panMax: 9.2,
  },
};

export const ARCHETYPE_EMOJI: Record<EngineArchetypeId, string> = {
  coffee: '☕',
  diner: '🍜',
  bookstore: '📚',
  botanical: '🪴',
  record: '💿',
  florist: '💐',
};

const BASE_PALETTES: Record<EngineArchetypeId, ArchetypePalette> = {
  coffee: {
    wall1F: '#EFE8DC',
    wall2F: '#F3ECE0',
    wood: '#B88A60',
    roof: '#6D8B74',
    awningA: '#6D8B74',
    awningB: '#F5EFE6',
    accent: '#5C7762',
    signBorder: '#6D8B74',
  },
  diner: {
    wall1F: '#C46D5E',
    wall2F: '#E8D7BE',
    wood: '#7E563F',
    roof: '#7A8B95',
    awningA: '#D95B43',
    awningB: '#F5EFE6',
    accent: '#D95B43',
    signBorder: '#C45B49',
  },
  bookstore: {
    wall1F: '#5B7387',
    wall2F: '#E6DBC9',
    wood: '#9A6F4A',
    roof: '#5A6773',
    awningA: '#546E84',
    awningB: '#F3ECE0',
    accent: '#D49A5A',
    signBorder: '#546E84',
  },
  botanical: {
    wall1F: '#DCE3D5',
    wall2F: '#ECF0E5',
    wood: '#B6895E',
    roof: '#7A9A7E',
    awningA: '#7A9A7E',
    awningB: '#F5F1E6',
    accent: '#C47B5A',
    signBorder: '#688A6C',
  },
  record: {
    wall1F: '#4E5666',
    wall2F: '#E8D9C4',
    wood: '#7E5438',
    roof: '#464C59',
    awningA: '#C67B43',
    awningB: '#F3E9D8',
    accent: '#D99148',
    signBorder: '#C67B43',
  },
  florist: {
    wall1F: '#F2E6DF',
    wall2F: '#FAF2EC',
    wood: '#B88A62',
    roof: '#8BA68E',
    awningA: '#D9948E',
    awningB: '#FAF4EB',
    accent: '#C97B78',
    signBorder: '#C97B78',
  },
};

const VARIANT_OVERRIDES: Record<PaletteVariantId, Partial<ArchetypePalette>> = {
  classic: {},
  cream: {
    wall1F: '#F1E8DA',
    wall2F: '#F5EFE4',
    awningA: '#8E7A65',
    accent: '#B88A60',
    signBorder: '#8E7A65',
  },
  brick: {
    wall1F: '#C26B5D',
    wall2F: '#EAD9C0',
    awningA: '#B85A4A',
    accent: '#D95B43',
    signBorder: '#B85A4A',
  },
  sage: {
    wall1F: '#DCE3D6',
    wall2F: '#EAEFE4',
    awningA: '#6D8B74',
    roof: '#6D8B74',
    accent: '#5C7A63',
    signBorder: '#6D8B74',
  },
  amber: {
    wall1F: '#E8CFA8',
    wall2F: '#F2E3C9',
    awningA: '#C78A4A',
    accent: '#D9944A',
    signBorder: '#B5793E',
  },
  slate: {
    wall1F: '#627688',
    wall2F: '#E4DCD0',
    awningA: '#516578',
    roof: '#5A6A79',
    accent: '#7A8E9E',
    signBorder: '#516578',
  },
};

export function resolveArchetypePalette(
  archetype: EngineArchetypeId,
  variant: PaletteVariantId = 'classic'
): ArchetypePalette {
  const base = BASE_PALETTES[archetype];
  if (!variant || variant === 'classic') return base;
  return { ...base, ...VARIANT_OVERRIDES[variant] };
}

export function getShopAnchorHeight(level: ShopLevel): number {
  switch (level) {
    case 1:
      return 2.32;
    case 2:
      return 2.46;
    case 3:
      return 3.42;
    case 4:
      return 3.98;
  }
}
