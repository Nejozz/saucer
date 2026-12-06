// Theatre.js studio (AGPL-3.0): the timeline editor. Loaded only with ?studio; never used by the game itself.
import dv from './theatre-dataverse.js';
globalThis.__THEATRE_DV__ = dv;
const m = await import('./studio-inner.js');
export default m.default;
