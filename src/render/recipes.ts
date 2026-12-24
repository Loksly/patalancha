/**
 * Every model that takes long enough to sculpt that it should not be made on the main thread, by
 * name: a recipe can be sent to a worker, a function cannot.
 */
import type { BufferGeometry } from 'three';
import { greasePiece, type GreasePiece } from './greaseModels';
import { OIL, bossGeometry, plugPiece, type BossId, type PlugPiece } from './bosses';
import { decorGeometry, type DecorKind } from './decor';
import { kitchenGeometry, type KitchenKind } from './kitchenDecor';
import { journeyGeometry, type JourneyModel } from './journeyModels';
import { toyBoxGeometry } from './props';
import { bathBombGeometry, crownGeometry, duckGeometry, grimeGeometry, patosaurioGeometry, roleGeometry, type GrimeKind, type Lod, type RoleModel, type SkinId } from './models';
import { dishRimGeometry, tubGlassGeometry, tubRimGeometry } from './tub';

export type Recipe =
  | ['grime', GrimeKind, Lod]
  | ['duck', SkinId, Lod]
  | ['sleeper', SkinId]
  | ['sledder', SkinId]
  | ['patosaurio', SkinId]
  | ['role', RoleModel]
  | ['decor', DecorKind, number]
  | ['kitchen', KitchenKind, number]
  | ['tubGlass']
  | ['tubRim']
  | ['dishRim']
  | ['plug', PlugPiece]
  // Portraits of the journey.
  | ['boss', BossId]
  | ['grease', GreasePiece]
  | ['crown']
  | ['toybox']
  | ['bathbomb']
  | ['journey', JourneyModel];

export function build(recipe: Recipe): BufferGeometry {
  switch (recipe[0]) {
    case 'grime': return grimeGeometry(recipe[1], recipe[2]);
    case 'duck': return duckGeometry(recipe[1], recipe[2]);
    case 'sleeper': return duckGeometry(recipe[1], 'mid', true);
    case 'sledder': return duckGeometry(recipe[1], 'mid', false, true);
    case 'patosaurio': return patosaurioGeometry(recipe[1]);
    case 'role': return roleGeometry(recipe[1]);
    case 'decor': return decorGeometry(recipe[1], recipe[2]);
    case 'kitchen': return kitchenGeometry(recipe[1], recipe[2]);
    case 'tubGlass': return tubGlassGeometry();
    case 'tubRim': return tubRimGeometry();
    case 'dishRim': return dishRimGeometry();
    case 'plug': return plugPiece(recipe[1]);
    case 'boss': return bossGeometry(recipe[1]);
    case 'grease': return greasePiece(recipe[1], OIL);
    case 'crown': return crownGeometry();
    case 'toybox': return toyBoxGeometry();
    case 'bathbomb': return bathBombGeometry(0x12c8ff, 0xffffff, 'game');
    case 'journey': return journeyGeometry(recipe[1]);
  }
}
