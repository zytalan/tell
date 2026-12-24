/**
 * Progress reporting for long stages. Stages run synchronously (usually inside a worker) and call
 * `report` now and then; `payload` may carry something worth showing while the world is being made.
 */
export interface ProgressEvent {
  stage: string;
  /** 0..1 within the stage. */
  frac: number;
  note?: string;
  payload?: unknown;
}

export type Report = (e: ProgressEvent) => void;

export const silent: Report = () => {};
