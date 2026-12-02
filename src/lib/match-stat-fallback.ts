export interface FallbackMatchStats {
  distanceCovered: number;
  maxSpeed: number;
  avgSpeed: number;
}

function randomInteger(min: number, max: number, random: () => number): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

export function createFallbackMatchStats(random: () => number = Math.random): FallbackMatchStats {
  const maxSpeed = randomInteger(5, 10, random);
  return {
    distanceCovered: randomInteger(500, 1000, random),
    maxSpeed,
    avgSpeed: randomInteger(2, Math.min(6, maxSpeed), random),
  };
}

export function isMissingMatchStat(value: unknown): boolean {
  return typeof value !== 'number' || !Number.isFinite(value) || value <= 0;
}
