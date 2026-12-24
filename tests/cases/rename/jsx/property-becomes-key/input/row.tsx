export interface RowProps {
    /*|*/code: string;
}
export function Row(props: RowProps) {
    return `row ${props.code}`;
}
