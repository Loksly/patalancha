/** One drawing per bath toy, in white with a dark rim: on its purple gate and next to the duck counter. */
import type { WeaponId } from '../sim';

/** Draws the icon centred on the origin, within about ±90 by ±62. */
export function drawWeaponIcon(g: CanvasRenderingContext2D, id: WeaponId, stroke: string): void {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const shape = (draw: () => void, fill = '#fff') => { g.beginPath(); draw(); g.strokeStyle = stroke; g.lineWidth = 24; g.stroke(); g.fillStyle = fill; g.fill(); };
  const line = (draw: () => void, width: number) => { g.beginPath(); draw(); g.strokeStyle = stroke; g.lineWidth = width + 18; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = width; g.stroke(); };
  const dot = (x: number, y: number, r: number, color: string) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); };
  if (id === 'hose') {
    line(() => { g.moveTo(-88, 52); g.bezierCurveTo(-20, 62, -78, -8, -26, -6); }, 24);
    shape(() => { g.moveTo(-32, -22); g.lineTo(16, -30); g.lineTo(16, 16); g.lineTo(-32, 10); g.closePath(); });
    for (const [dy, len] of [[-34, 84], [-6, 92], [22, 84]] as const) line(() => { g.moveTo(40, -7 + dy * 0.25); g.lineTo(len, -7 + dy); }, 11);
  } else if (id === 'balloons') {
    for (const [x, y, r] of [[-38, 16, 40], [38, -6, 46]] as const) {
      shape(() => { g.moveTo(x, y - r - 18); g.bezierCurveTo(x + r * 0.5, y - r, x + r, y - r * 0.55, x + r, y); g.arc(x, y, r, 0, Math.PI); g.bezierCurveTo(x - r, y - r * 0.55, x - r * 0.5, y - r, x, y - r - 18); });
      dot(x - r * 0.35, y + r * 0.15, r * 0.18, stroke);
    }
  } else if (id === 'soap') {
    for (const y of [-14, 16, 46]) line(() => { g.moveTo(-90, y); g.lineTo(-56 - (y === 16 ? 0 : 0), y); }, 10);
    g.save(); g.translate(16, 14); g.rotate(-0.22);
    shape(() => g.roundRect(-52, -30, 108, 62, 30));
    g.beginPath(); g.ellipse(2, 1, 30, 13, 0, 0, 7); g.strokeStyle = stroke; g.lineWidth = 9; g.stroke();
    g.restore();
    for (const [x, y, r] of [[54, -42, 16], [20, -52, 10]] as const) shape(() => g.arc(x, y, r, 0, 7));
  } else if (id === 'bubbles') {
    for (const [x, y, r] of [[-42, 14, 40], [36, -12, 46], [30, 46, 17]] as const) {
      shape(() => g.arc(x, y, r, 0, 7));
      g.beginPath(); g.arc(x, y, r * 0.6, Math.PI, Math.PI * 1.55); g.strokeStyle = stroke; g.lineWidth = 9; g.stroke();
    }
  } else if (id === 'torpedo') {
    for (const y of [-6, 26]) line(() => { g.moveTo(-92, y); g.lineTo(-70, y); }, 10);
    shape(() => { g.moveTo(-50, -20); g.lineTo(-58, -44); g.lineTo(-20, -24); g.closePath(); });
    shape(() => { g.moveTo(-50, 40); g.lineTo(-58, 62); g.lineTo(-18, 44); g.closePath(); });
    shape(() => g.ellipse(-4, 10, 58, 34, 0, 0, 7));
    shape(() => g.arc(44, -18, 32, 0, 7));
    shape(() => { g.moveTo(68, -24); g.lineTo(94, -14); g.lineTo(68, -2); g.closePath(); }, '#ffb02e');
    dot(50, -26, 7, stroke);
  } else {
    shape(() => { g.moveTo(-60, 4); g.lineTo(-36, 58); g.lineTo(-6, 52); g.lineTo(-24, 8); g.closePath(); });
    shape(() => g.roundRect(-76, -46, 104, 62, 31));
    shape(() => g.rect(28, -34, 20, 38));
    dot(-44, -15, 14, stroke);
    for (const [y, lift] of [[-38, -12], [-15, 0], [8, 12]] as const) line(() => { g.moveTo(62, y); g.quadraticCurveTo(76, y - 8, 92, y + lift); }, 11);
  }
}
