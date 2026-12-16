/** Premium plans. The server charges from this list; the browser only ever sends a plan id. */
export interface Plan {
  id: string;
  name: string;
  /** whole rupees, paid once */
  price: number;
  months: number;
  per: string;
}

export const PLANS: Plan[] = [
  { id: "monthly", name: "Monthly", price: 149, months: 1, per: "for 1 month" },
  { id: "quarterly", name: "Quarterly", price: 349, months: 3, per: "for 3 months" },
  { id: "yearly", name: "Yearly", price: 999, months: 12, per: "for 12 months" },
];
