export interface Order {
    /*|*/total: number;
}
export const totalOf = (order: Order) => order.total;
