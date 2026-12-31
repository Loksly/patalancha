/**
 * Sculpting code that does not travel with the first download. Whoever needs one of these recipes
 * imports its file in `shapes/`, which registers it here; the worker asks for it by recipe.
 */
export const shapes: {
  boss?: typeof import('./bosses');
  journey?: typeof import('./journeyModels');
  kraken?: typeof import('./krakenModels');
  clog?: typeof import('./clogModels');
  kitchen?: typeof import('./kitchenDecor');
  islets?: typeof import('./islets');
} = {};

/** What each of those recipes needs before it can be built. */
export const SHAPE_FILES: Readonly<Record<string, () => Promise<unknown>>> = {
  boss: () => import('./shapes/boss'),
  grease: () => import('./shapes/boss'),
  journey: () => import('./shapes/journey'),
  plug: () => import('./shapes/boss'),
  kitchen: () => import('./shapes/kitchen'),
  islet: () => import('./shapes/islets'),
  kraken: () => import('./shapes/kraken'),
  clog: () => import('./shapes/clog'),
};
