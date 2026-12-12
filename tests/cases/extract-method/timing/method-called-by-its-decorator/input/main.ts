const seen: string[] = [];

function callNow(method: (this: Labels, name: string) => string, _context: ClassMethodDecoratorContext) {
    seen.push(method.call({ prefix: "<" } as Labels, "early"));
}

class Labels {
    prefix = "[";
    @callNow
    label(name: string) {
        return /*[*/this.prefix + name/*]*/;
    }
}

if (seen.join() !== "<early" || new Labels().label("x") !== "[x") throw new Error(seen.join());

export {};
