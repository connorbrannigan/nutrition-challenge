// Types only, so the web app can import this without pulling in Node code.
// The API loads the document itself with require.resolve('@nc/contracts/openapi.yaml').
export type { components, operations, paths } from './generated';
export type Schemas = import('./generated').components['schemas'];
