class Base {
    /*|*/run() {
        return "base";
    }
    go() {
        return this.run();
    }
}
type Constructor = new (...args: any[]) => object;
function loud<T extends Constructor>(base: T) {
    return class extends base {
        run() {
            return "loud";
        }
    };
}
const Loud = loud(Base);
if (new Loud().go() !== "loud") throw new Error();
