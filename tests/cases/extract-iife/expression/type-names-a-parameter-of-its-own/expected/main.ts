export function check(value: object, same: (value: object, other: typeof value) => boolean) {
    return ((same: (value: object, other: typeof value) => boolean, value: object): boolean => same(value, value))(same, value);
}

if (!check({}, (one, other) => one === other)) throw new Error("check");
