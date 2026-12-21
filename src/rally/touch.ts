/** The race owns held pointers, so a late release can't restore a previous run's inputs. */
export class TouchKeys {
  private readonly held = new Map<number, number>();

  press(pointer: number, bit: number) {
    this.held.set(pointer, bit);
  }

  release(pointer: number) {
    this.held.delete(pointer);
  }

  clear() {
    this.held.clear();
  }

  get bits() {
    let bits = 0;
    for (const bit of this.held.values()) bits |= bit;
    return bits;
  }
}
