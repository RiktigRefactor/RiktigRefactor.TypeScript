class Vault {
    #secret = "s3";
    reveal(prefix: string) {
        return Vault.#withSecret(this, prefix);
    }

    static #withSecret(self: Vault, prefix: string): string {
        return prefix + self.#secret;
    }
}

if (new Vault().reveal(">") !== ">s3") throw new Error("reveal");
let threw = false;
try {
    Vault.prototype.reveal.call({} as Vault, ">");
} catch (error) {
    threw = error instanceof TypeError;
}
if (!threw) throw new Error("the brand check must still throw a TypeError");

export {};
