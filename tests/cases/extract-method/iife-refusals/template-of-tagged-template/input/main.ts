const tag: any = (strings: TemplateStringsArray, value: number) => strings.raw.join("|") + value;

function render(value: number): string {
    return tag/*[*/`a${value}b`/*]*/;
}

if (render(1) !== "a|b1") throw new Error(render(1));

export {};
