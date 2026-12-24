declare global {
    namespace JSX {
        interface IntrinsicElements {
            b: object;
        }
    }
}
export const h = (tag: string) => `h:${tag}`;
export const v = (tag: string) => `v:${tag}`;
