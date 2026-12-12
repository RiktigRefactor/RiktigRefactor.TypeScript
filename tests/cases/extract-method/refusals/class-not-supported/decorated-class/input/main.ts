function replaced<T extends new (...args: any[]) => object>(target: T, _context: ClassDecoratorContext): T {
    return class extends target {};
}

@replaced
class Greeter {
    name = "g";
    greet() {
        return /*[*/"hi " + this.name/*]*/;
    }
}

if (new Greeter().greet() !== "hi g") throw new Error("greet");

export {};
