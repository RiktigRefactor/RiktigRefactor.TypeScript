function tag(strings: TemplateStringsArray, value: number) {
    return strings[0] + value;
}

const text = tag`a${/*[*/1/*]*/}`;

if (text !== "a1") throw new Error(text);
export {};
