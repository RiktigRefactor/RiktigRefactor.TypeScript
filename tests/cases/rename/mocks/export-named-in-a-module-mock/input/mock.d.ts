declare module "node:test" {
    export const mock: {
        module(specifier: string, options: { namedExports: object }): void;
        method(object: object, name: PropertyKey, implementation: Function): void;
    };
}
