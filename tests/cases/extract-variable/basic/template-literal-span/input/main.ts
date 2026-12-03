const trace: string[] = [];
function part(label: string) {
    trace.push(label);
    return label;
}

const text = `${/*[*/part("x")/*]*/}-${part("y")}`;

if (text !== "x-y" || trace.join() !== "x,y") throw new Error(text);
export {};
