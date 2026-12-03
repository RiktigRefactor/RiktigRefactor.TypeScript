const target = {
    run(_ignored?: number): string {
        return "old";
    },
};
function replace() {
    target.run = () => "new";
    return 0;
}

const result = target.run(/*[*/replace()/*]*/);

if (result !== "old") throw new Error(result);
export {};
