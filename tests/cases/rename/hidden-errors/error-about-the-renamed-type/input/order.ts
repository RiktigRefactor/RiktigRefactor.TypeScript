export interface /*|*/Order {
    total: number;
    tax: number;
}
export const totalOf = (order: Order) => order.total;
