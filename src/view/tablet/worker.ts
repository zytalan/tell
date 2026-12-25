/** The other side of `Workshop`. */
import { handCopy } from './copy.ts';
import { buffersOf, finish, snapshot, type Delivery, type Order } from './workshop.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = ({ data }: MessageEvent<Order>) => {
  try {
    if (data.drawing) {
      scope.postMessage({ id: data.id, drawing: handCopy(data.spec) } satisfies Delivery);
      return;
    }
    if (data.picture) {
      const picture = snapshot(data.spec, data.picture);
      scope.postMessage({ id: data.id, picture } satisfies Delivery, [picture.data.buffer]);
      return;
    }
    const plate = finish(data.spec, data.max);
    scope.postMessage({ id: data.id, plate } satisfies Delivery, buffersOf(plate));
  } catch (e) {
    scope.postMessage({ id: data.id, error: String(e) } satisfies Delivery);
  }
};
