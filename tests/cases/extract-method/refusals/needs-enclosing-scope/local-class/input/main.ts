export function tag(name: string) {
    class Tag {
        constructor(readonly text: string) {}
    }
    return /*[*/new Tag("#" + name).text/*]*/;
}

if (tag("a") !== "#a") throw new Error("tag");
