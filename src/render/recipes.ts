/**
 * Every model that takes long enough to sculpt that it should not be made on the main thread, by
 * name: a recipe can be sent to a worker, a function cannot.
 */
import type { BufferGeometry } from 'three';
import { plugPiece, type PlugPiece } from './bosses';
import { decorGeometry, type DecorKind } from './decor';
import { duckGeometry, grimeGeometry, patosaurioGeometry, roleGeometry, type GrimeKind, type Lod, type RoleModel, type SkinId } from './models';
import { tubGlassGeometry, tubRimGeometry } from './tub';

export type Recipe =
  | ['grime', GrimeKind, Lod]
  | ['duck', SkinId, Lod]
  | ['patosaurio', SkinId]
  | ['role', RoleModel]
  | ['decor', DecorKind, number]
  | ['tubGlass']
  | ['tubRim']
  | ['plug', PlugPiece];

export function build(recipe: Recipe): BufferGeometry {
  switch (recipe[0]) {
    case 'grime': return grimeGeometry(recipe[1], recipe[2]);
    case 'duck': return duckGeometry(recipe[1], recipe[2]);
    case 'patosaurio': return patosaurioGeometry(recipe[1]);
    case 'role': return roleGeometry(recipe[1]);
    case 'decor': return decorGeometry(recipe[1], recipe[2]);
    case 'tubGlass': return tubGlassGeometry();
    case 'tubRim': return tubRimGeometry();
    case 'plug': return plugPiece(recipe[1]);
  }
}
