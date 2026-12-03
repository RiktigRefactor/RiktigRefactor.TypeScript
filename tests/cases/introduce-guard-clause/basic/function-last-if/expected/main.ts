export {};

const log: string[] = [];
function ship(order: { paid: boolean }) {
    if (!order.paid) {
        return;
    }
    log.push("shipped");
    log.push("mailed");
}

ship({ paid: true });
ship({ paid: false });
if (log.join(",") !== "shipped,mailed") throw new Error(log.join(","));
