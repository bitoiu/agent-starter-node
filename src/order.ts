import { getMenuItem, type MenuItem } from './menu.ts';

export interface OrderLine {
  item: MenuItem;
  quantity: number;
}

/** A closed order, returned when the customer buys. */
export interface Receipt {
  lines: OrderLine[];
  total: number; // in cents
}

/**
 * Holds the state of a single customer's order across turns. Not tied to
 * LiveKit — wrap these methods in agent tools to expose them to the LLM.
 */
export class Order {
  private lines: OrderLine[] = [];
  private closed = false;

  /** Current line items, most recent last. */
  get items(): readonly OrderLine[] {
    return this.lines;
  }

  /** Sum of all line items, in cents. */
  get total(): number {
    return this.lines.reduce((sum, line) => sum + line.item.price * line.quantity, 0);
  }

  /** Whether the order has been bought and can no longer be modified. */
  get isClosed(): boolean {
    return this.closed;
  }

  /**
   * Add a menu item to the order. If it's already present, the quantity is
   * increased. Throws if the id is unknown or the order is already closed.
   */
  add(id: string, quantity = 1): OrderLine {
    this.assertOpen();
    if (quantity < 1) {
      throw new Error(`Quantity must be at least one, got ${quantity}.`);
    }
    const item = getMenuItem(id);
    if (!item) {
      throw new Error(`No menu item with id "${id}".`);
    }

    const existing = this.lines.find((line) => line.item.id === id);
    if (existing) {
      existing.quantity += quantity;
      return existing;
    }

    const line: OrderLine = { item, quantity };
    this.lines.push(line);
    return line;
  }

  /**
   * Remove an item from the order. With no quantity, the whole line is
   * removed; otherwise that many are taken off (and the line dropped if it
   * reaches zero). Throws if the item isn't in the order or it's closed.
   */
  remove(id: string, quantity?: number): void {
    this.assertOpen();
    const index = this.lines.findIndex((line) => line.item.id === id);
    if (index === -1) {
      throw new Error(`Item "${id}" is not in the order.`);
    }

    if (quantity === undefined || quantity >= this.lines[index]!.quantity) {
      this.lines.splice(index, 1);
      return;
    }
    if (quantity < 1) {
      throw new Error(`Quantity must be at least one, got ${quantity}.`);
    }
    this.lines[index]!.quantity -= quantity;
  }

  /** Empty the order. Throws if it's already closed. */
  clear(): void {
    this.assertOpen();
    this.lines = [];
  }

  /**
   * Close the order (the customer buys). Returns the receipt and locks the
   * order against further changes. Throws if it's empty or already closed.
   */
  close(): Receipt {
    this.assertOpen();
    if (this.lines.length === 0) {
      throw new Error('Cannot close an empty order.');
    }
    const receipt: Receipt = { lines: [...this.lines], total: this.total };
    this.closed = true;
    return receipt;
  }

  private assertOpen(): void {
    if (this.closed) {
      throw new Error('The order is closed and can no longer be changed.');
    }
  }
}
