export interface Order {
    sum: number;
}
export const totalOf = (order: Order) => order.sum;
