function plan(
    advance: (moving: boolean) => number = (moving) => /*[*/moving ? step + 1 : 0/*]*/,
    first: number = advance(false),
    step: number = 3,
) {
    return first + step + advance(true);
}

if (plan() !== 7) throw new Error(String(plan()));

export {};
