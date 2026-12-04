/**
 * Process-level GraveyardIndex singleton for use in Next.js route handlers
 * and server components. The index is built on first access and rebuilt
 * automatically whenever `needsRebuild()` returns true.
 */
import { GraveyardIndex } from './index';

let instance: GraveyardIndex | null = null;

async function getIndex(): Promise<GraveyardIndex> {
  if (!instance) {
    instance = new GraveyardIndex();
  }
  if (instance.needsRebuild()) {
    await instance.build();
  }
  return instance;
}

export { getIndex };
