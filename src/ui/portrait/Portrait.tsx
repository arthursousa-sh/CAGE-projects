// Portrait.tsx — M15: a fighter, drawn. draw.ts decides every shape; this file
// only chooses the crop and puts the shapes in the document. The same props
// always give the same markup.

import { useMemo } from 'preact/hooks';
import type { Gear } from '../../engine/types';
import { drawFigure, NO_DAMAGE, type Damage, type Expression, type Shape } from './draw';
import { parseFaceCode, type FaceCode } from './faceCode';
import { GLOVES, SHORTS } from './palette';
import { NO_WEAR, type WearLayers } from './wear';
import styles from './Portrait.module.css';

export type Crop = 'head' | 'bust' | 'body';

const VIEW: Record<Crop, { box: string; ratio: number }> = {
  head: { box: '43 12 114 114', ratio: 1 },
  bust: { box: '10 4 180 180', ratio: 1 },
  body: { box: '0 0 200 300', ratio: 1.5 },
};

interface PortraitProps {
  /** A `FaceCode`, or its serialized string (e.g. `Fighter.face`). */
  face: string | FaceCode;
  /** Width; the height follows the crop. */
  size?: string;
  crop?: Crop;
  stance?: 'orthodox' | 'southpaw';
  expression?: Expression;
  /** What tonight has done to him (fight night only). */
  damage?: Damage;
  /** What the years have (career/wear, §15.4). */
  wear?: WearLayers;
  gear?: Gear;
  /** For the people around the cage: a shirt's colour. */
  shirt?: string;
  turn?: number;
  /** Backs the figure with its corner's colour. */
  corner?: 'red' | 'blue';
}

const draw = (shapes: Shape[]) =>
  shapes.map((shape, i) => (
    <path
      key={i}
      d={shape.d}
      fill={shape.fill ?? 'none'}
      stroke={shape.stroke}
      stroke-width={shape.width}
      opacity={shape.opacity}
      data-part={shape.part}
    />
  ));

export function Portrait({
  face, size, crop = 'head', stance = 'orthodox', expression = 'neutral', damage = NO_DAMAGE, wear = NO_WEAR,
  gear, shirt, turn = 0, corner,
}: PortraitProps) {
  const code = typeof face === 'string' ? face : JSON.stringify(face);
  const figure = useMemo(
    () => drawFigure(typeof face === 'string' ? parseFaceCode(face) : face, {
      expression, damage, wear, turn, ...(shirt ? { shirt } : {}),
      ...(gear ? { shorts: SHORTS[gear.shorts % SHORTS.length], gloves: GLOVES[gear.gloves % GLOVES.length] } : {}),
    }),
    [code, expression, damage, wear, turn, gear?.shorts, gear?.gloves, shirt],
  );
  const { box, ratio } = VIEW[crop];
  const lean = figure.tilt ? `rotate(${figure.tilt} 100 132)` : undefined;
  const classes = [styles.root, styles[crop], corner ? styles[corner] : ''].filter(Boolean).join(' ');
  return (
    <div class={classes} style={size ? `--portrait-size:${size};--portrait-ratio:${ratio}` : `--portrait-ratio:${ratio}`}>
      <svg
        class={`${styles.svg}${stance === 'southpaw' ? ` ${styles.southpaw}` : ''}`}
        viewBox={box}
        data-stance={stance}
        data-expression={expression}
        aria-hidden="true"
      >
        <g transform={lean}>{draw(figure.back.filter((shape) => shape.part.startsWith('hair')))}</g>
        {crop !== 'head' && draw(figure.back.filter((shape) => !shape.part.startsWith('hair')))}
        {draw(crop === 'head' ? figure.body.filter((shape) => !shape.part.startsWith('shorts')) : figure.body)}
        <g transform={lean}>{draw(figure.head)}</g>
        {crop !== 'head' && draw(figure.front)}
      </svg>
    </div>
  );
}
