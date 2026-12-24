export function describe(value: number, labels: { "typeof value": string }) {
    return /*[*/labels["typeof value"] + value/*]*/;
}

if (describe(1, { "typeof value": "number " }) !== "number 1") throw new Error("describe");
