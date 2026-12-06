// Theatre.js core (Apache-2.0), served with the game. dataverse is shared with the studio through a global.
import dv from './theatre-dataverse.js';
globalThis.__THEATRE_DV__ = dv;
const m = await import('./core-inner.js');
export const { getProject, types, onChange, val } = m;
export default m.default;
