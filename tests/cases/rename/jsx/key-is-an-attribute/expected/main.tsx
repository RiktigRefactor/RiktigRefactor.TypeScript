declare global {
    namespace JSX {
        interface Element {}
    }
}

function h(component: (props: any) => string, props: object) {
    return component(props);
}

interface RowProps {
    code: string;
}

function Row(props: RowProps) {
    return `row ${props.code}`;
}

if (String(<Row code="A1" />) !== "row A1") throw new Error("wrong");
export {};
