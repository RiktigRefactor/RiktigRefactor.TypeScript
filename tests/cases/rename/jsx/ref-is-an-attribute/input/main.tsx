declare global {
    namespace JSX {
        interface Element {}
    }
}

function h(component: (props: any) => string, props: object) {
    return component(props);
}

interface RowProps {
    /*|*/ref: string;
}

function Row(props: RowProps) {
    return `row ${props.ref}`;
}

if (String(<Row ref="A1" />) !== "row A1") throw new Error("wrong");
export {};
