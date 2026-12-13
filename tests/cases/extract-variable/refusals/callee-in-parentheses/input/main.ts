const target = {
    name: "t",
    who() {
        return this.name;
    },
};

const result = (/*[*/target.who/*]*/)();

if (result !== "t") throw new Error("who");
export {};
