declare module "node:test" {
    export const mock: {
        module(specifier: string, options: { namedExports?: object }): void;
    };
}
