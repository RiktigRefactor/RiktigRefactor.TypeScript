export {};

function run(choice: number) {
    switch (choice) {
        case 1:
            let /*|*/unused = "one";
            return "first";
        default:
            return "other";
    }
}

if (run(1) !== "first" || run(2) !== "other") throw new Error("run");
