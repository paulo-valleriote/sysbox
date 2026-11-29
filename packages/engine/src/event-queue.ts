/** Min-heap of timed callbacks; ties break by insertion order so runs are deterministic. */
export class EventQueue {
  // Parallel arrays instead of one object per event: no allocation per schedule, and the sift loops read plain numbers.
  private times = new Float64Array(1024);
  private seqs = new Float64Array(1024);
  private runs: Array<(() => void) | undefined> = new Array(1024);
  private length = 0;
  private seq = 0;

  get size(): number {
    return this.length;
  }

  schedule(time: number, run: () => void): void {
    if (this.length === this.times.length) this.grow();
    const { times, seqs, runs } = this;
    const seq = this.seq++;
    let i = this.length++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!(time < times[parent]! || (time === times[parent] && seq < seqs[parent]!))) break;
      times[i] = times[parent]!;
      seqs[i] = seqs[parent]!;
      runs[i] = runs[parent];
      i = parent;
    }
    times[i] = time;
    seqs[i] = seq;
    runs[i] = run;
  }

  /** Time of the next event, or Infinity when empty. */
  peekTime(): number {
    return this.length === 0 ? Infinity : this.times[0]!;
  }

  /** Removes the earliest event and runs it; does nothing when empty. */
  runNext(): void {
    if (this.length === 0) return;
    const { times, seqs, runs } = this;
    const top = runs[0]!;
    const last = --this.length;
    const time = times[last]!;
    const seq = seqs[last]!;
    const run = runs[last];
    runs[last] = undefined; // let the callback be collected
    if (last > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= last) break;
        if (child + 1 < last && (times[child + 1]! < times[child]! || (times[child + 1] === times[child] && seqs[child + 1]! < seqs[child]!))) child++;
        if (!(times[child]! < time || (times[child] === time && seqs[child]! < seq))) break;
        times[i] = times[child]!;
        seqs[i] = seqs[child]!;
        runs[i] = runs[child];
        i = child;
      }
      times[i] = time;
      seqs[i] = seq;
      runs[i] = run;
    }
    top();
  }

  private grow() {
    const capacity = this.times.length * 2;
    const times = new Float64Array(capacity);
    const seqs = new Float64Array(capacity);
    times.set(this.times);
    seqs.set(this.seqs);
    this.times = times;
    this.seqs = seqs;
    this.runs.length = capacity;
  }
}
