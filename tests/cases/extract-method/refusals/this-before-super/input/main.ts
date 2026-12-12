class Base {}

class Derived extends Base {
    label = "d";
    constructor(log: string[]) {
        const note = (ready: boolean) => {
            /*[*/if (ready) log.push(this.label);
            else log.push("early");/*]*/
        };
        note(false);
        super();
        note(true);
    }
}

const log: string[] = [];
new Derived(log);
if (log.join() !== "early,d") throw new Error(log.join());

export {};
