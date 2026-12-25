declare global {
    namespace JSX {
        interface Element {}
    }
}

function h(component: (props: any) => string, props: object) {
    return component(props);
}

interface RowProps {
    anchor: string;
}

function Row(props: RowProps) {
    return `row ${props.anchor}`;
}

if (String(<Row anchor="A1" />) !== "row A1") throw new Error("wrong");
export {};
