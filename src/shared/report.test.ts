import { describe, expect, it } from 'vitest';
import { describeAge, describeOutcome } from './report';

const MIN = 60_000;

describe('describeAge', () => {
  const now = 1_764_300_000_000;

  it('says "just now" under a minute', () => {
    expect(describeAge(now - 59_000, now)).toBe('just now');
    // A clock that moved backwards is not "in the future".
    expect(describeAge(now + 5_000, now)).toBe('just now');
  });

  it('counts whole minutes under an hour', () => {
    expect(describeAge(now - MIN, now)).toBe('1 min ago');
    expect(describeAge(now - 59 * MIN - 59_000, now)).toBe('59 min ago');
  });

  it('counts whole hours under a day, then days', () => {
    expect(describeAge(now - 60 * MIN, now)).toBe('1 h ago');
    expect(describeAge(now - 23 * 60 * MIN, now)).toBe('23 h ago');
    expect(describeAge(now - 24 * 60 * MIN, now)).toBe('1 d ago');
  });
});

describe('describeOutcome', () => {
  it('adds the reason to skipped and failed fields only', () => {
    expect(describeOutcome({ outcome: 'skipped', reason: 'disabled' })).toBe('skipped: disabled');
    expect(describeOutcome({ outcome: 'failed', reason: 'page reset it' })).toBe(
      'failed: page reset it',
    );
    expect(describeOutcome({ outcome: 'adjusted', reason: 'truncated' })).toBe('adjusted');
    expect(describeOutcome({ outcome: 'skipped' })).toBe('skipped');
  });
});
