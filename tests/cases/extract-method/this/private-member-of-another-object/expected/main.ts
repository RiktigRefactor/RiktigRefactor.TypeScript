class Account {
    private balance: number;
    constructor(balance: number) {
        this.balance = balance;
    }
    static equal(one: Account, other: Account) {
        return Account.#sameBalance(one, other);
    }

    static #sameBalance(one: Account, other: Account): boolean {
        return one.balance === other.balance;
    }
}

if (!Account.equal(new Account(1), new Account(1)) || Account.equal(new Account(1), new Account(2))) {
    throw new Error("equal");
}

export {};
