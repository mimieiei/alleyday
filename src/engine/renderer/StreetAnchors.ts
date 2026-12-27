import * as THREE from 'three';
import type { ShopAnchor, StreetAnchorsPayload, VacantSlotAnchor } from '../types';
import { ARCHETYPE_EMOJI, STREET_SLOT_POSITIONS } from '../recipes/streetSlots';
import type { IsoCamera } from './IsoCamera';
import type { AssembledShopHandle } from '../builders/ShopAssembler';
import type {
  BulletinBoardHandle,
  PublicPropsHandle,
  VacantLotHandle,
} from '../builders/StreetPropsManager';

export function computeOccupiedBounds(occupiedSlots: readonly number[]): {
  centerX: number;
  spanX: number;
} {
  if (occupiedSlots.length === 0) {
    return { centerX: STREET_SLOT_POSITIONS[1][0], spanX: 6.5 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  for (const idx of occupiedSlots) {
    const x = STREET_SLOT_POSITIONS[idx][0];
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }
  return { centerX: (minX + maxX) * 0.5, spanX: Math.max(3.2, maxX - minX) };
}

export interface SceneAnchorParams {
  shopsBySlot: ReadonlyMap<number, AssembledShopHandle>;
  vacantLots: readonly VacantLotHandle[];
  slotStatuses: readonly ('occupied' | 'vacant' | 'for_rent_locked')[];
  bulletinBoard: BulletinBoardHandle;
  publicProps: PublicPropsHandle;
  isoCamera: IsoCamera;
  hasActiveEcho: boolean;
  tempVec3: THREE.Vector3;
}

export function computeSceneAnchors(params: SceneAnchorParams): StreetAnchorsPayload {
  const shops: ShopAnchor[] = [];
  const vacantSlots: VacantSlotAnchor[] = [];

  for (let i = 0; i < 6; i++) {
    const shop = params.shopsBySlot.get(i);
    if (shop) {
      shop.getAnchorWorldPosition(params.tempVec3);
      const proj = params.isoCamera.projectWorldToScreen(params.tempVec3);
      shops.push({
        id: shop.id,
        slotIndex: i,
        archetype: shop.archetype,
        level: shop.level,
        displayName: shop.displayName,
        signboardText: shop.signboardText,
        emoji: ARCHETYPE_EMOJI[shop.archetype],
        isOpen: shop.isOpen,
        dailyStatus: shop.dailyStatus,
        hasTodayMemo: shop.hasTodayMemo,
        totalLights: shop.totalLights,
        x: proj.x,
        y: proj.y,
        visible: proj.visible,
      });
    } else {
      const lot = params.vacantLots[i];
      lot.getAnchorWorldPosition(params.tempVec3);
      const proj = params.isoCamera.projectWorldToScreen(params.tempVec3);
      const st = params.slotStatuses[i];
      vacantSlots.push({
        slotIndex: i,
        status: st === 'for_rent_locked' ? 'for_rent_locked' : 'vacant',
        x: proj.x,
        y: proj.y,
        visible: proj.visible,
      });
    }
  }

  params.bulletinBoard.getWorldPosition(params.tempVec3);
  const boardProj = params.isoCamera.projectWorldToScreen(params.tempVec3);

  // 橘貓回音信封定位：若橘貓已解鎖顯示在貓頭頂旁；若橘貓尚未解鎖則優雅落在街角公佈欄旁
  let catEchoProj = boardProj;
  if (params.publicProps.cat.group.visible) {
    params.publicProps.cat.getHeadWorldPosition(params.tempVec3);
    params.tempVec3.y += 0.24;
    catEchoProj = params.isoCamera.projectWorldToScreen(params.tempVec3);
  }

  return {
    shops,
    vacantSlots,
    bulletinBoard: boardProj,
    catEcho: {
      ...catEchoProj,
      active: params.hasActiveEcho,
    },
  };
}
