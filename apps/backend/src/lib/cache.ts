/**
 * O(1) Doubly-Linked-List + HashMap LRU Cache with TTL eviction.
 * Designed for bounded-memory hot-path lookups across high-traffic API handlers.
 */
interface LRUNode<K, V> {
  key: K;
  value: V;
  expiresAt: number;
  prev: LRUNode<K, V> | null;
  next: LRUNode<K, V> | null;
}

export class LRUCache<K, V> {
  private readonly capacity: number;
  private readonly defaultTtlMs: number;
  private readonly map = new Map<K, LRUNode<K, V>>();
  private head: LRUNode<K, V> | null = null;
  private tail: LRUNode<K, V> | null = null;

  constructor(capacity = 500, defaultTtlMs = 15_000) {
    this.capacity = Math.max(1, capacity);
    this.defaultTtlMs = defaultTtlMs;
  }

  private moveToFront(node: LRUNode<K, V>): void {
    if (this.head === node) return;
    if (node.prev) node.prev.next = node.next;
    if (node.next) node.next.prev = node.prev;
    if (this.tail === node) this.tail = node.prev;

    node.prev = null;
    node.next = this.head;
    if (this.head) this.head.prev = node;
    this.head = node;
    if (!this.tail) this.tail = node;
  }

  private removeNode(node: LRUNode<K, V>): void {
    if (node.prev) node.prev.next = node.next;
    else this.head = node.next;
    if (node.next) node.next.prev = node.prev;
    else this.tail = node.prev;
    node.prev = null;
    node.next = null;
  }

  get(key: K): V | undefined {
    const node = this.map.get(key);
    if (!node) return undefined;
    if (Date.now() > node.expiresAt) {
      this.removeNode(node);
      this.map.delete(key);
      return undefined;
    }
    this.moveToFront(node);
    return node.value;
  }

  set(key: K, value: V, ttlMs = this.defaultTtlMs): void {
    const expiresAt = Date.now() + ttlMs;
    const existing = this.map.get(key);
    if (existing) {
      existing.value = value;
      existing.expiresAt = expiresAt;
      this.moveToFront(existing);
      return;
    }

    const node: LRUNode<K, V> = {
      key,
      value,
      expiresAt,
      prev: null,
      next: null,
    };
    this.map.set(key, node);
    this.moveToFront(node);

    if (this.map.size > this.capacity && this.tail) {
      const lru = this.tail;
      this.removeNode(lru);
      this.map.delete(lru.key);
    }
  }

  delete(key: K): void {
    const node = this.map.get(key);
    if (!node) return;
    this.removeNode(node);
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
    this.head = null;
    this.tail = null;
  }
}
