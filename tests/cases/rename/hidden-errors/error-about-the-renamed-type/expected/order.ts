export interface Sale {
    total: number;
    tax: number;
}
export const totalOf = (order: Sale) => order.total;
