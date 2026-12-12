const seen: string[] = [];

function callNow(method: (this: void, name: string) => string, _context: ClassMethodDecoratorContext) {
    seen.push(method("early"));
}

class Labels {
    @callNow
    static label(this: void, name: string) {
        return computeLabel(name);
    }
}

function computeLabel(name: string): string {
    return "<" + name + ">";
}

if (seen.join() !== "<early>" || Labels.label("x") !== "<x>") throw new Error(seen.join());

export {};
