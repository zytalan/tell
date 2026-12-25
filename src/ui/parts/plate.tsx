/** A photograph: a black plate with an object on it under a lamp that follows the hand. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ObjectView } from '../../view/tablet/renderer.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import { Workshop } from '../../view/tablet/workshop.ts';

let shop: Workshop | undefined;

export function Plate({ spec, light = [312, 17], label, children }: { spec: ObjectSpec | undefined; light?: [number, number]; label: string; children?: ComponentChildren }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ObjectView | undefined>(undefined);
  const [there, setThere] = useState(false);

  useEffect(() => {
    const v = new ObjectView(canvas.current!);
    v.scaleBar = true;
    v.idle = true;
    view.current = v;
    return () => v.dispose();
  }, []);

  useEffect(() => {
    if (!spec) return undefined;
    let here = true;
    shop ??= new Workshop();
    void shop.make(spec, 1400).then((plate) => {
      if (!here) return;
      view.current?.show(plate);
      view.current?.light(light[0], light[1]);
      setThere(true);
    });
    return () => {
      here = false;
    };
  }, [spec]);

  return (
    <figure class="plate">
      <canvas ref={canvas} aria-label={label} style={{ opacity: there ? 1 : 0, transition: 'opacity 700ms' }} />
      <figcaption>{children}</figcaption>
    </figure>
  );
}
