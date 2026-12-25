declare global {
    namespace JSX {
        interface Element {}
    }
}

function h(component: (props: any) => string, props: object) {
    return component(props);
}

interface RowProps {
    /*|*/key: string;
}

function Row(props: RowProps) {
    return `row ${props.key}`;
}

if (String(<Row key="A1" />) !== "row A1") throw new Error("wrong");
export {};
