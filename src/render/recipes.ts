/**
 * Every model that takes long enough to sculpt that it should not be made on the main thread, by
 * name: a recipe can be sent to a worker, a function cannot.
 */
import type { BufferGeometry } from 'three';
import type { BossId, PlugPiece } from './bosses';
import type { GreasePiece } from './greaseModels';
import { decorGeometry, type DecorKind } from './decor';
import type { KitchenKind } from './kitchenDecor';
import type { IsletKind } from './islets';
import type { JourneyModel } from './journeyModels';
import type { KrakenPiece } from './krakenModels';
import type { ClogPiece } from './clogModels';
import { brushGeometry, eggShellGeometry, toyBoxGeometry } from './props';
import { shapes } from './shapes';
import { bathBombGeometry, crownGeometry, duckGeometry, grimeGeometry, guideGeometry, patosaurioGeometry, roleGeometry, type GrimeKind, type Lod, type RoleModel, type SkinId } from './models';
import { dishRimGeometry, tubGlassGeometry, tubRimGeometry } from './tub';

export type Recipe =
  | ['grime', GrimeKind, Lod]
  | ['spore', Lod]
  | ['duck', SkinId, Lod]
  | ['sleeper', SkinId]
  | ['sledder', SkinId]
  | ['guide']
  | ['patosaurio', SkinId, ('game' | 'far')?]
  | ['role', RoleModel]
  | ['decor', DecorKind, number, 'far'?]
  | ['kitchen', KitchenKind, number]
  | ['islet', IsletKind, boolean]
  | ['tubGlass']
  | ['tubRim']
  | ['dishRim']
  | ['plug', PlugPiece]
  // Portraits of the journey.
  | ['boss', BossId]
  | ['grease', GreasePiece]
  | ['crown']
  | ['toybox']
  | ['bathbomb', number, number]
  | ['brush']
  | ['shell']
  | ['journey', JourneyModel]
  | ['kraken', KrakenPiece]
  | ['clog', ClogPiece];

export function build(recipe: Recipe): BufferGeometry {
  switch (recipe[0]) {
    case 'grime': return grimeGeometry(recipe[1], recipe[2]);
    case 'spore': return grimeGeometry('mold', recipe[1], true);
    case 'duck': return duckGeometry(recipe[1], recipe[2]);
    case 'sleeper': return duckGeometry(recipe[1], 'mid', true);
    case 'sledder': return duckGeometry(recipe[1], 'mid', false, true);
    case 'guide': return guideGeometry();
    case 'patosaurio': return patosaurioGeometry(recipe[1], recipe[2]);
    case 'role': return roleGeometry(recipe[1]);
    case 'decor': return decorGeometry(recipe[1], recipe[2], !!recipe[3]);
    case 'kitchen': return shapes.kitchen!.kitchenGeometry(recipe[1], recipe[2]);
    case 'islet': return shapes.islets!.isletGeometry(recipe[1], recipe[2]);
    case 'tubGlass': return tubGlassGeometry();
    case 'tubRim': return tubRimGeometry();
    case 'dishRim': return dishRimGeometry();
    case 'plug': return shapes.boss!.plugPiece(recipe[1]);
    case 'boss': return shapes.boss!.bossGeometry(recipe[1]);
    case 'grease': return shapes.boss!.greasePiece(recipe[1], shapes.boss!.OIL);
    case 'crown': return crownGeometry();
    case 'toybox': return toyBoxGeometry();
    case 'bathbomb': return bathBombGeometry(recipe[1], recipe[2], 'game');
    case 'brush': return brushGeometry();
    case 'shell': return eggShellGeometry();
    case 'journey': return shapes.journey!.journeyGeometry(recipe[1]);
    case 'kraken': return shapes.kraken!.krakenPiece(recipe[1]);
    case 'clog': return shapes.clog!.clogPiece(recipe[1]);
  }
}
