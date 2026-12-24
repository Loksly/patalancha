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
  weapon_hose: 'Manguera', weapon_balloons: 'Globos', weapon_soap: 'Pastilla', weapon_bubbles: 'Pompas', weapon_torpedo: 'Torpedos', weapon_dryer: 'Secador',
  'level.1': 'La fila de los +1', 'level.2': 'Bombas de baño', 'level.3': 'Elige puerta', 'level.4': 'El Grandullón', 'level.5': 'Remolinos', 'level.6': 'Don Tapón', 'boss.plug': 'Don Tapón', patosaurio: '¡Patosaurio!', 'boss.grease': 'Chef Grasa', 'boss.hairkraken': 'Pelukraken', 'boss.clog': 'El Gran Atasco',
  'tip.boss': 'Al fondo espera alguien muy grande…', 'tip.ring': '¡Sal de lo que pinta en el agua y dale en la anilla!',
  'tip.move': 'Arrastra (o usa las flechas) para moverte', 'tip.blue': 'Las puertas azules suman patos', 'tip.shoot': '¡Tus patos disparan solos!',
  'tip.tub': '¡Llena la bañera!', 'tip.bomb': 'Dispara a las bombas desde lejos', 'tip.chain': 'Una bomba enciende otra',
  'tip.weapon': 'Puerta morada: un arma durante 12 segundos', 'tip.avalanche': 'Medidor lleno: ¡Avalancha!', 'tip.pairs': 'De cada pareja solo cuenta una', 'tip.red': 'Las rojas quitan patos',
  'tip.brute': '¡Dispara al Grandullón hasta encogerlo!', 'tip.upgrade': 'Las puertas doradas mejoran tus patos',
  'tip.formation': 'Puedes cambiar de formación', 'tip.drain': 'En fila esquivas mejor los remolinos', 'tip.line': 'En línea cubres todo el canal', 'tip.fork': 'Un islote: elige por dónde', paths: 'caminos recorridos {n} de {of}', 'tip.falls': 'Dos cascadas: ¿por cuál te tiras?', 'tip.shapes': 'Estrecho: Fila. Ancho: Línea',
  map: 'Mapa', wardrobe: 'Armario', records: 'Récords', settings: 'Ajustes', about: 'Acerca de', back: 'Atrás', soon: 'Pronto', river: 'Río sin fin', daily: 'La ola del día',
  who: '¿Quién juega?', player: 'Patito {n}', newPlayer: 'Nuevo', name: 'Nombre', locked: 'Bloqueado', best: 'Récord', newRecord: '¡Nuevo récord!',
  starsAt: '★★ con {a} patos · ★★★ con {b}', tactics: 'Tácticas', tacticsLater: 'Las tácticas se abren al llegar al nivel 3', tacticSlots: 'Elige {n}', noRecords: 'Aún no hay récords',
  skins: 'Patos', trails: 'Estelas', wear: 'Puesto', price: '{n} perlas', needPearls: 'Te faltan {n} perlas', buy: 'Comprar por {n} perlas',
  music: 'Música', sound: 'Efectos', vibration: 'Vibración', quality: 'Calidad', language: 'Idioma', motion: 'Movimiento', auto: 'Auto', low: 'Baja', medium: 'Media', high: 'Alta',
  reduced: 'Reducido', full: 'Completo', on: 'Sí', off: 'No', louder: 'Subir', quieter: 'Bajar',
  profile: 'Jugador', remove: 'Borrar jugador', confirmRemove: '¿Seguro? Toca otra vez', exportSave: 'Exportar partidas', importSave: 'Importar partidas', imported: 'Partidas importadas', importFailed: 'Ese archivo no es una partida de Patalancha',
  recovered: 'La partida guardada estaba dañada: empezamos de cero (queda una copia)', update: 'Hay una versión nueva', updateNow: 'Actualizar',
  aboutText: 'Un juego libre, sin anuncios, sin compras y sin conexión. No envía nada a ningún sitio.', license: 'Licencia MIT. Con three.js (MIT) y las fuentes Lilita One y Baloo 2 (OFL).', source: 'Código fuente', version: 'Versión {v}',
  'skin.classic': 'Clásico', 'skin.pirate': 'Pirata', 'skin.ninja': 'Ninja', 'skin.chef': 'Chef', 'skin.viking': 'Vikingo', 'skin.astronaut': 'Astronauta', 'skin.punk': 'Punki', 'skin.wizard': 'Mago', 'skin.flamenco': 'Flamenco', 'skin.robot': 'Robot', 'skin.unicorn': 'Unicornio', 'skin.disco': 'Disco',
  'update.ready': 'Hay una versión nueva', 'update.now': 'Actualizar',
  'trail.water': 'Agua', 'trail.rainbow': 'Arcoíris', 'trail.confetti': 'Confeti', 'trail.lava': 'Lava', 'trail.neon': 'Neón',
  'tactic.early': 'Madrugadores', 'tactic.early.pro': 'Empiezas con +10 patos', 'tactic.early.con': '−10 % de cadencia',
  'tactic.aim': 'Buena puntería', 'tactic.aim.pro': '+30 % de alcance', 'tactic.aim.con': '−15 % de cadencia',
  'tactic.fizz': 'Efervescencia', 'tactic.fizz.pro': 'Bombas un 40 % más grandes', 'tactic.fizz.con': 'También para tus patos',
  'tactic.interest': 'Interés compuesto', 'tactic.interest.pro': 'Las + dan +1 por cada 20 patos', 'tactic.interest.con': 'Las × dan 1 menos por cada 10',
  'tactic.kamikaze': 'Patos kamikaze', 'tactic.kamikaze.pro': 'El pato que cae explota', 'tactic.kamikaze.con': 'Los paraguas no funcionan',
  'tactic.grip': 'Bien agarrados', 'tactic.grip.pro': 'Remolinos y cepillos hacen la mitad', 'tactic.grip.con': 'Te mueves un 15 % más lento',
  'tactic.lazy': 'Ola perezosa', 'tactic.lazy.pro': 'La Avalancha hace el doble', 'tactic.lazy.con': 'Cuesta un 50 % más',
  'tactic.magnet': 'Imán de perlas', 'tactic.magnet.pro': '+50 % de perlas y las atrae', 'tactic.magnet.con': '+10 % de Mugre',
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
  weapon_hose: 'Hose', weapon_balloons: 'Balloons', weapon_soap: 'Soap', weapon_bubbles: 'Bubbles', weapon_torpedo: 'Torpedoes', weapon_dryer: 'Dryer',
  'level.1': 'The +1 line', 'level.2': 'Bath bombs', 'level.3': 'Pick a gate', 'level.4': 'The Big One', 'level.5': 'Whirlpools', 'level.6': 'Big Plug', 'boss.plug': 'Big Plug', patosaurio: 'Duckosaurus!', 'boss.grease': 'Chef Grease', 'boss.hairkraken': 'Hairkraken', 'boss.clog': 'The Great Clog',
  'tip.boss': 'Somebody very big waits ahead…', 'tip.ring': 'Get off what it paints on the water and hit its ring!',
  'tip.move': 'Drag (or use the arrow keys) to steer', 'tip.blue': 'Blue gates add ducks', 'tip.shoot': 'Your ducks shoot by themselves!',
  'tip.tub': 'Fill the bathtub!', 'tip.bomb': 'Shoot bath bombs from a distance', 'tip.chain': 'One bomb lights the next',
  'tip.weapon': 'Purple gate: a weapon for 12 seconds', 'tip.avalanche': 'Meter full: Avalanche!', 'tip.pairs': 'Only one gate of a pair counts', 'tip.red': 'Red gates take ducks away',
  'tip.brute': 'Keep shooting the big one to shrink it!', 'tip.upgrade': 'Golden gates upgrade your ducks',
  'tip.formation': 'You can change formation', 'tip.drain': 'A file slips past whirlpools', 'tip.line': 'A line covers the whole channel', 'tip.fork': 'An islet: pick your side', paths: '{n} of {of} paths travelled', 'tip.falls': 'Two waterfalls: which one do you jump?', 'tip.shapes': 'Narrow: File. Wide: Line',
  map: 'Map', wardrobe: 'Wardrobe', records: 'Records', settings: 'Settings', about: 'About', back: 'Back', soon: 'Soon', river: 'Endless river', daily: 'Wave of the day',
  who: 'Who is playing?', player: 'Duckling {n}', newPlayer: 'New', name: 'Name', locked: 'Locked', best: 'Best', newRecord: 'New record!',
  starsAt: '★★ with {a} ducks · ★★★ with {b}', tactics: 'Tactics', tacticsLater: 'Tactics open when you reach level 3', tacticSlots: 'Pick {n}', noRecords: 'No records yet',
  skins: 'Ducks', trails: 'Trails', wear: 'Wearing', price: '{n} pearls', needPearls: '{n} more pearls needed', buy: 'Buy for {n} pearls',
  music: 'Music', sound: 'Effects', vibration: 'Vibration', quality: 'Quality', language: 'Language', motion: 'Motion', auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High',
  reduced: 'Reduced', full: 'Full', on: 'On', off: 'Off', louder: 'Louder', quieter: 'Quieter',
  profile: 'Player', remove: 'Delete player', confirmRemove: 'Sure? Tap again', exportSave: 'Export saves', importSave: 'Import saves', imported: 'Saves imported', importFailed: 'That file is not a Patalancha save',
  recovered: 'The saved game was damaged: starting over (a copy was kept)', update: 'A new version is ready', updateNow: 'Update',
  aboutText: 'A free game: no ads, no purchases, works offline. Nothing is ever sent anywhere.', license: 'MIT licence. Uses three.js (MIT) and the Lilita One and Baloo 2 fonts (OFL).', source: 'Source code', version: 'Version {v}',
  'skin.classic': 'Classic', 'skin.pirate': 'Pirate', 'skin.ninja': 'Ninja', 'skin.chef': 'Chef', 'skin.viking': 'Viking', 'skin.astronaut': 'Astronaut', 'skin.punk': 'Punk', 'skin.wizard': 'Wizard', 'skin.flamenco': 'Flamenco', 'skin.robot': 'Robot', 'skin.unicorn': 'Unicorn', 'skin.disco': 'Disco',
  'update.ready': 'A new version is ready', 'update.now': 'Update',
  'trail.water': 'Water', 'trail.rainbow': 'Rainbow', 'trail.confetti': 'Confetti', 'trail.lava': 'Lava', 'trail.neon': 'Neon',
  'tactic.early': 'Early birds', 'tactic.early.pro': 'Start with +10 ducks', 'tactic.early.con': '−10% fire rate',
  'tactic.aim': 'Sharp shooters', 'tactic.aim.pro': '+30% range', 'tactic.aim.con': '−15% fire rate',
  'tactic.fizz': 'Extra fizz', 'tactic.fizz.pro': 'Bath bombs 40% bigger', 'tactic.fizz.con': 'For your ducks too',
  'tactic.interest': 'Compound interest', 'tactic.interest.pro': '+ gates give +1 per 20 ducks', 'tactic.interest.con': '× gates give 1 less per 10',
  'tactic.kamikaze': 'Kamikaze ducks', 'tactic.kamikaze.pro': 'A falling duck explodes', 'tactic.kamikaze.con': 'Umbrellas stop working',
  'tactic.grip': 'Good grip', 'tactic.grip.pro': 'Whirlpools and brushes hurt half', 'tactic.grip.con': 'You steer 15% slower',
  'tactic.lazy': 'Lazy wave', 'tactic.lazy.pro': 'The Avalanche hits twice as hard', 'tactic.lazy.con': 'It costs 50% more',
  'tactic.magnet': 'Pearl magnet', 'tactic.magnet.pro': '+50% pearls, and they come to you', 'tactic.magnet.con': '+10% Grime',
};
const tables = { es, en };
export type Lang = keyof typeof tables;
export const deviceLang = (): Lang => (typeof navigator !== 'undefined' && navigator.language?.startsWith('es') ? 'es' : 'en');
export let lang: Lang = deviceLang();
export const setLang = (l: Lang | 'auto'): void => { lang = l === 'auto' ? deviceLang() : l; };
export function t(key: Key | string, vars: Record<string, string | number> = {}): string {
  let s: string = (tables[lang] as Record<string, string>)[key] ?? key;
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
