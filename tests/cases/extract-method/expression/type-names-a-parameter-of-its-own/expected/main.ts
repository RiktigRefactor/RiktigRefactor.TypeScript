export function check(value: object, same: (value: object, other: typeof value) => boolean) {
    return extracted(same, value);
}

function extracted(same: (value: object, other: typeof value) => boolean, value: object): boolean {
    return same(value, value);
}

if (!check({}, (one, other) => one === other)) throw new Error("check");
