/**
 * Photographs of pieces: small ones for lists, made in the background one after the other and kept as long as the page lives, and
 * the piece itself under the lamp when one of them is opened.
 */
import { signal } from '@preact/signals';
import { useEffect, useState } from 'preact/hooks';
import type { PieceId } from '../../desk/types.ts';
import type { PieceView, View } from '../../game/types.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import { Workshop } from '../../view/tablet/workshop.ts';
import { Plate } from '../parts/plate.tsx';
import { game, wish } from './play.ts';
import { pieceFrom, pieceName } from './words.tsx';

/** Pixels along the longer side: twice what a list shows, for screens with fine dots. */
const SIZE = 160;
const kept = new Map<string, Promise<string>>();
/** Another workshop than that of the big plates: nobody should wait for a tablet behind thirty sherds. */
let shop: Workshop | undefined;

const keyOf = (id: PieceId): string => `${game.peek()?.seed}/${game.peek()?.no}/${id}`;

/** The address of a small photograph. */
export function photographOf(id: PieceId): Promise<string> {
  const key = keyOf(id);
  let p = kept.get(key);
  if (!p) {
    p = (async () => {
      const spec = await wish('photograph', { piece: id });
      if (!spec) throw new Error(`No piece ${id}`);
      const { width, height, data } = await (shop ??= new Workshop()).snap(spec, SIZE);
      const c = document.createElement('canvas');
      [c.width, c.height] = [width, height];
      c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
      const blob = await new Promise<Blob | null>((take) => c.toBlob(take));
      return blob ? URL.createObjectURL(blob) : c.toDataURL();
    })();
    kept.set(key, p);
    p.catch(() => kept.delete(key));
  }
  return p;
}

/** The piece that lies under the lamp, on top of everything else. */
export const underLamp = signal<PieceId | undefined>(undefined);

export function Photograph({ piece, caption }: { piece: PieceView; caption?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let here = true;
    void photographOf(piece.id).then((x) => here && setSrc(x), () => undefined);
    return () => {
      here = false;
    };
  }, [piece.id]);
  return (
    <button type="button" class="photo" title={caption ?? pieceName(piece)} aria-label={`${pieceName(piece)}. Put it under the lamp`} onClick={() => (underLamp.value = piece.id)}>
      {src ? <img src={src} alt="" /> : <span class="dark" />}
    </button>
  );
}

/** One piece under the lamp, large. The page beneath stays as it is. */
export function Lamp({ v }: { v: View }) {
  const id = underLamp.value;
  const piece = id === undefined ? undefined : v.pieces[id];
  const [spec, setSpec] = useState<ObjectSpec | undefined>();
  useEffect(() => {
    if (id === undefined) return undefined;
    setSpec(undefined);
    let here = true;
    void wish('photograph', { piece: id }).then((s) => here && setSpec(s));
    const close = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') underLamp.value = undefined;
    };
    window.addEventListener('keydown', close);
    return () => {
      here = false;
      window.removeEventListener('keydown', close);
    };
  }, [id]);
  if (!piece) return null;
  return (
    <div class="lamp" role="dialog" aria-label={pieceName(piece)}>
      <Plate spec={spec} fine={1100} label="The piece under the lamp. The arrow keys move the lamp, with shift they turn the piece.">
        <p>{pieceName(piece)}</p>
        <p>{pieceFrom(v, piece)}</p>
      </Plate>
      <button type="button" class="shut" ref={(el) => el?.focus({ preventScroll: true })} onClick={() => (underLamp.value = undefined)}>
        Put it back
      </button>
    </div>
  );
}
