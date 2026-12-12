function toggle(on: boolean) {
    let mode = extracted();
    if (!on) mode = "off";
    return mode;
}

function extracted(): string {
    return "on";
}

if (toggle(false) !== "off") throw new Error("toggle");

export {};
