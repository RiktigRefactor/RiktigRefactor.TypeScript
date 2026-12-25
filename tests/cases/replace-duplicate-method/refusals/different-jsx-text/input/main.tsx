declare global {
    namespace JSX {
        interface IntrinsicElements {
            button: {};
        }
        interface Element {}
    }
}

function h(tag: string, props: unknown, ...children: unknown[]) {
    return `<${tag}>${children.join("")}</${tag}>`;
}

export {};

function first() {
    return <button>Save</button>;
}

function /*|*/second() {
    return <button>Cancel</button>;
}

if (String(first()) !== "<button>Save</button>" || String(second()) !== "<button>Cancel</button>") throw new Error("wrong");
