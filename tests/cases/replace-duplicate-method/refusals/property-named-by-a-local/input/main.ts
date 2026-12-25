export {};

function first(net: number): object {
    return { net };
}

function /*|*/second(gross: number): object {
    return { gross };
}

const text = JSON.stringify([first(1), second(2)]);
if (text !== '[{"net":1},{"gross":2}]') throw new Error(text);
