import { localHost, studioPort } from '@aigdk/devkit/local-addresses';

export { localHost as studioHost, studioPort };
export const studioUrl = `http://${localHost}:${studioPort}/`;
