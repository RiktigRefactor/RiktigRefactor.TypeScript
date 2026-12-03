const account = { balance: 1 };
function deposit() {
    account.balance = 100;
    return 1;
}

account.balance += /*[*/deposit()/*]*/;

if (account.balance !== 2) throw new Error("balance " + account.balance);
export {};
