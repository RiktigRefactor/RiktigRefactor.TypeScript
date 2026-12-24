import { mock } from "node:test";
/** Works as `mock` of Jest and Vitest do, which take a path without its extension. */
export const vi = {
    mock(path: string, factory: () => object) {
        mock.module(new URL(`${path}.js`, import.meta.url).href, { namedExports: factory() });
    },
};
