export function describe(value: number, labels: { "typeof value": string }) {
    return extracted(labels, value);
}

function extracted(labels: { "typeof value": string; }, value: number): string {
    return labels["typeof value"] + value;
}

if (describe(1, { "typeof value": "number " }) !== "number 1") throw new Error("describe");
