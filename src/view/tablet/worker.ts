/** The other side of `Workshop`. */
import { buffersOf, finish, type Delivery, type Order } from './workshop.ts';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = ({ data }: MessageEvent<Order>) => {
  try {
    const plate = finish(data.spec, data.max);
    scope.postMessage({ id: data.id, plate } satisfies Delivery, buffersOf(plate));
  } catch (e) {
    scope.postMessage({ id: data.id, error: String(e) } satisfies Delivery);
  }
};
