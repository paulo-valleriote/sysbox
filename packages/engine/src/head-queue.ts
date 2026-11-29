/** FIFO with O(1) shift: a head index that is compacted now and then instead of re-indexing every time. */
export class HeadQueue<T> {
  private items: T[] = [];
  private head = 0;

  get size(): number {
    return this.items.length - this.head;
  }

  push(item: T): void {
    this.items.push(item);
  }

  peek(): T | undefined {
    return this.size > 0 ? this.items[this.head] : undefined;
  }

  shift(): T | undefined {
    if (this.size === 0) return undefined;
    const item = this.items[this.head];
    this.head++;
    if (this.head > 1024 && this.head * 2 > this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return item;
  }

  /** Removes items from the front while `predicate` holds. */
  dropWhile(predicate: (item: T) => boolean): void {
    while (this.size > 0 && predicate(this.items[this.head]!)) this.shift();
  }

  toArray(): T[] {
    return this.items.slice(this.head);
  }
}
