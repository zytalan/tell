/** A photograph: a black plate with an object on it under a lamp that follows the hand. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ObjectView } from '../../view/tablet/renderer.ts';
import type { ObjectSpec } from '../../view/tablet/types.ts';
import { Workshop } from '../../view/tablet/workshop.ts';

let shop: Workshop | undefined;
const workshop = (): Workshop => (shop ??= new Workshop());

/** The drawing that is published beside a photograph. */
export const drawingOf = (spec: ObjectSpec): Promise<string> => workshop().draw(spec);

interface Props {
  spec: ObjectSpec | undefined;
  /** Where the lamp stands at first: degrees clockwise from the top, degrees above the face. */
  light?: [number, number];
  /** Height samples along the longer side of the object. */
  fine?: number;
  label: string;
  /** SVG in object millimetres to lay over the picture. */
  overlay?: string;
  /** Somebody pointed at a place of the object, in millimetres. */
  onpick?: (x: number, y: number) => void;
  /** It lies on a sheet that scrolls: wheel and finger move the sheet, not the picture. */
  within?: boolean;
  /** The caption, under the scale. */
  children?: ComponentChildren;
}

/** Said on the black plate until there is something to see on it, if that takes longer than a moment. */
export const Dark = () => <p class="dark coming soon">The object is being brought to the lamp.</p>;

export function Plate({ spec, light = [312, 17], fine = 1400, label, overlay, onpick, within, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<ObjectView | undefined>(undefined);
  const pick = useRef(onpick);
  pick.current = onpick;
  const [there, setThere] = useState(false);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    const el = canvas.current!;
    const v = new ObjectView(el);
    v.scaleBar = true;
    v.idle = true;
    if (onpick) v.onpick = (x, y) => pick.current?.(x, y);
    if (within) el.style.touchAction = 'pan-y';
    view.current = v;
    return () => v.dispose();
  }, []);

  useEffect(() => {
    if (!spec) return undefined;
    let here = true;
    void workshop()
      .make(spec, fine)
      .then((plate) => {
        if (!here) return;
        view.current?.show(plate);
        view.current?.light(light[0], light[1]);
        setThere(true);
      })
      .catch((e: Error) => here && setFailed(e.message));
    return () => {
      here = false;
      setThere(false);
      setFailed('');
    };
  }, [spec]);

  useEffect(() => view.current?.markOverlay(overlay || undefined), [overlay, there]);

  return (
    <figure
      class="plate"
      onWheelCapture={(e: WheelEvent) => {
        // With the key that enlarges everything else on a page it comes closer.
        if (within && !e.ctrlKey) e.stopPropagation();
      }}
    >
      <canvas ref={canvas} aria-label={label} style={{ opacity: there ? 1 : 0, transition: 'opacity 700ms' }} />
      {!there && (failed ? <p class="dark">It cannot be shown here. {failed.split('\n')[0]}</p> : <Dark />)}
      <figcaption>{children}</figcaption>
    </figure>
  );
}
