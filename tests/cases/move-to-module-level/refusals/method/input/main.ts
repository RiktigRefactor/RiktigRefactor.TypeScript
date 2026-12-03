export {};

class A {
    /*|*/run() {
        return 1;
    }
}

if (new A().run() !== 1) throw new Error("wrong");
