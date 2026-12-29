declare global {
    namespace JSX {
        interface IntrinsicElements { p: object }
        interface ElementChildrenAttribute { children: object }
    }
}
export function h(tag: string, _: object | null, ...children: unknown[]) {
    return `<${tag}>${children.join("|")}</${tag}>`;
}
