declare module "node:test" {
    export const mock: {
        module(specifier: string, options: { defaultExport?: unknown; namedExports?: object }): void;
        method(object: object, name: PropertyKey, implementation: Function): void;
    };
}
