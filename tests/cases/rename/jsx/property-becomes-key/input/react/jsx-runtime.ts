export namespace JSX {
    export type Element = string;
    export interface IntrinsicAttributes {
        key?: string;
    }
}
/** React takes the key out of the properties. */
export const jsx = (component: (props: any) => string, props: object, _key?: string) => component(props);
export const jsxs = jsx;
