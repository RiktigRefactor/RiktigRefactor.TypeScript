const trace: string[] = [];
function part(label: string) {
    trace.push(label);
    return label;
}

const name = part("x");
const text = `${name}-${part("y")}`;

if (text !== "x-y" || trace.join() !== "x,y") throw new Error(text);
export {};
