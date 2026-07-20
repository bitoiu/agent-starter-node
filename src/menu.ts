// The kiosk menu. Prices are in cents to keep totals free of floating-point rounding.

export interface MenuItem {
  id: string;
  name: string;
  category: 'burger' | 'chicken' | 'sides' | 'drinks' | 'dessert';
  price: number; // in cents
}

export const MENU: MenuItem[] = [
  { id: 'big-mac', name: 'Big Mac', category: 'burger', price: 599 },
  { id: 'quarter-pounder', name: 'Quarter Pounder with Cheese', category: 'burger', price: 649 },
  { id: 'cheeseburger', name: 'Cheeseburger', category: 'burger', price: 249 },
  { id: 'mcnuggets-6', name: 'Six Piece Chicken McNuggets', category: 'chicken', price: 499 },
  { id: 'mcchicken', name: 'McChicken', category: 'chicken', price: 349 },
  { id: 'fries', name: 'Fries', category: 'sides', price: 279 },
  { id: 'hash-browns', name: 'Hash Browns', category: 'sides', price: 199 },
  { id: 'coca-cola', name: 'Coca-Cola', category: 'drinks', price: 179 },
  { id: 'coffee', name: 'Coffee', category: 'drinks', price: 149 },
  { id: 'mcflurry', name: 'McFlurry', category: 'dessert', price: 399 },
];

/** Look up a menu item by its id. Returns undefined if there is no such item. */
export function getMenuItem(id: string): MenuItem | undefined {
  return MENU.find((item) => item.id === id);
}
