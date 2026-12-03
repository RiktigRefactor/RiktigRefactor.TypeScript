class C {
    /*[*/"a"/*]*/ = 1;
}

if (new C().a !== 1) throw new Error("C");
export {};
