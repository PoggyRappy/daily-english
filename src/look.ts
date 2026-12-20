// 小芽的外觀設定（顏色、配件），存在 IndexedDB。
export type MascotColor = 'mint' | 'sky' | 'sakura' | 'sunset' | 'lavender';
export type MascotAccessory = 'none' | 'scarf' | 'glasses' | 'hat' | 'crown';

export interface MascotLook {
  color: MascotColor;
  accessory: MascotAccessory;
}

export const DEFAULT_LOOK: MascotLook = { color: 'mint', accessory: 'none' };
