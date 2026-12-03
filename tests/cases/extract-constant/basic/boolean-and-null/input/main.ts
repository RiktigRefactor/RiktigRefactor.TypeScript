function pick(flag: boolean | null) {
    return flag === /*[*/true/*]*/ ? "yes" : "no";
}

if (pick(true) !== "yes" || pick(null) !== "no") throw new Error("pick");
export {};
