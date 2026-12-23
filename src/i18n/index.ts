/** Every string the player reads lives here. */
const es = {
  title: 'Patalancha', subtitle: 'Patitos de goma contra la Mugre',
  play: 'Jugar', level: 'Nivel', splash: 'Chapoteo', normal: 'Normal', storm: 'Tormenta', difficulty: 'Dificultad',
  pause: 'Pausa', resume: 'Seguir', retry: 'Repetir', menu: 'Menú', next: 'Siguiente', skip: 'Toca para saltar',
  won: '¡Conseguido!', lost: '¡Casi!', lostHint: 'Esta vez gana la Mugre', score: 'Puntos', pearls: 'Perlas', ducks: 'Patos',
  combo: 'Combo', wedge: 'Cuña', line: 'Línea', file: 'Fila', avalanche: '¡Avalancha!', stars: '{n} de 3 estrellas',
  quack: '¡cuac!', shield: '¡clonc!', finish: 'META', chainBonus: '¡Cadena ×{n}!',
  up_rate: 'Cadencia', up_range: 'Alcance', up_damage: 'Daño +1', up_pierce: 'Atraviesa',
  role_fireman: 'Bombero', role_umbrella: 'Paraguas', role_whistle: 'Silbato',
  'level.1': 'La fila de los +1', 'level.2': 'Bombas de baño', 'level.3': 'Elige puerta', 'level.4': 'El Grandullón', 'level.5': 'Remolinos',
  'tip.move': 'Arrastra (o usa las flechas) para moverte', 'tip.blue': 'Las puertas azules suman patos', 'tip.shoot': '¡Tus patos disparan solos!',
  'tip.tub': '¡Llena la bañera!', 'tip.bomb': 'Dispara a las bombas desde lejos', 'tip.chain': 'Una bomba enciende otra',
  'tip.avalanche': 'Medidor lleno: ¡Avalancha!', 'tip.pairs': 'De cada pareja solo cuenta una', 'tip.red': 'Las rojas quitan patos',
  'tip.brute': '¡Dispara al Grandullón hasta encogerlo!', 'tip.upgrade': 'Las puertas doradas mejoran tus patos',
  'tip.formation': 'Puedes cambiar de formación', 'tip.drain': 'En fila esquivas mejor los remolinos', 'tip.line': 'En línea cubres todo el canal',
};
export type Key = keyof typeof es;

const en: Record<Key, string> = {
  title: 'Patalancha', subtitle: 'Rubber ducks against the Grime',
  play: 'Play', level: 'Level', splash: 'Splash', normal: 'Normal', storm: 'Storm', difficulty: 'Difficulty',
  pause: 'Pause', resume: 'Resume', retry: 'Retry', menu: 'Menu', next: 'Next', skip: 'Tap to skip',
  won: 'You made it!', lost: 'So close!', lostHint: 'The Grime wins this time', score: 'Score', pearls: 'Pearls', ducks: 'Ducks',
  combo: 'Combo', wedge: 'Wedge', line: 'Line', file: 'File', avalanche: 'Avalanche!', stars: '{n} of 3 stars',
  quack: 'quack!', shield: 'clonk!', finish: 'FINISH', chainBonus: 'Chain ×{n}!',
  up_rate: 'Fire rate', up_range: 'Range', up_damage: 'Damage +1', up_pierce: 'Pierce',
  role_fireman: 'Fireduck', role_umbrella: 'Umbrella', role_whistle: 'Whistle',
  'level.1': 'The +1 line', 'level.2': 'Bath bombs', 'level.3': 'Pick a gate', 'level.4': 'The Big One', 'level.5': 'Whirlpools',
  'tip.move': 'Drag (or use the arrow keys) to steer', 'tip.blue': 'Blue gates add ducks', 'tip.shoot': 'Your ducks shoot by themselves!',
  'tip.tub': 'Fill the bathtub!', 'tip.bomb': 'Shoot bath bombs from a distance', 'tip.chain': 'One bomb lights the next',
  'tip.avalanche': 'Meter full: Avalanche!', 'tip.pairs': 'Only one gate of a pair counts', 'tip.red': 'Red gates take ducks away',
  'tip.brute': 'Keep shooting the big one to shrink it!', 'tip.upgrade': 'Golden gates upgrade your ducks',
  'tip.formation': 'You can change formation', 'tip.drain': 'A file slips past whirlpools', 'tip.line': 'A line covers the whole channel',
};

const tables = { es, en };
export type Lang = keyof typeof tables;
export let lang: Lang = typeof navigator !== 'undefined' && navigator.language?.startsWith('es') ? 'es' : 'en';
export const setLang = (l: Lang): void => { lang = l; };
export function t(key: Key | string, vars: Record<string, string | number> = {}): string {
  let s: string = (tables[lang] as Record<string, string>)[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
