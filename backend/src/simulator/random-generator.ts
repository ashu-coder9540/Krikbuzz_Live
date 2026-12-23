export interface RandomGenerator {
  next(): number
}

export class NormalRandomGenerator implements RandomGenerator {
  next(): number {
    return Math.random()
  }
}

export class SeededRandomGenerator implements RandomGenerator {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  next(): number {
    this.state = (1664525 * this.state + 1013904223) >>> 0
    return this.state / 0x100000000
  }
}
