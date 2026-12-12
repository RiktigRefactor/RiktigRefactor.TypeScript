function mode(prefix: string) {
    const state = extracted();
    const exact: "on" = state;
    return prefix + exact;
}

function extracted(): "on" {
    return "on";
}

if (mode(">") !== ">on") throw new Error("mode");

export {};
