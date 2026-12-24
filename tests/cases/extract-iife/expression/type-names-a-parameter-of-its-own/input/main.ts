export function check(value: object, same: (value: object, other: typeof value) => boolean) {
    return /*[*/same(value, value)/*]*/;
}

if (!check({}, (one, other) => one === other)) throw new Error("check");
