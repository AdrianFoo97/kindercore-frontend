import { describe, it, expect } from 'vitest';
import { getInitials } from '../../components/onboarding/avatar.js';

// A person's initials on an avatar, one rule everywhere (All Students, Guides observations, a staff member's career page;
// the user, 2027-01-02: "Manager view pages must work on a phone"): the first letters of the first two words, in capitals.
// Words in brackets, such as "(demo)", words that don't start with a letter, and the joining words of Malaysian names
// (bin, binti, bte, bt, b., a/l, a/p, s/o, d/o, @) don't count.

describe('A person’s initials on their avatar', () => {
  it('takes the first letters of the first two words — “Adrian Foo Jun Wei” is AF, “Test Teacher” is TT', () => {
    expect(getInitials('Adrian Foo Jun Wei')).toBe('AF');
    expect(getInitials('Test Teacher')).toBe('TT');
  });

  it('gives one letter for a one-word name — “Siti” is S', () => {
    expect(getInitials('Siti')).toBe('S');
  });

  it('leaves out a word in brackets — “Amirah (demo)” is A, not A(; “(Demo) Siti Aminah” is SA', () => {
    expect(getInitials('Amirah (demo)')).toBe('A');
    expect(getInitials('(Demo) Siti Aminah')).toBe('SA');
  });

  it('counts only words that start with a letter — “N Priyadarisni A/P Nathan” is NP, “Ahmad @ Mat Ali” is AM', () => {
    expect(getInitials('N Priyadarisni A/P Nathan')).toBe('NP');
    expect(getInitials('Ahmad @ Mat Ali')).toBe('AM');
  });

  it('skips the joining words of Malaysian names — “Aisyah binti Rahman” is AR, “Muhammad bin Ali” MA, “Raj a/l Kumar” RK, “Priya a/p Nathan” PN', () => {
    expect(getInitials('Aisyah binti Rahman')).toBe('AR');
    expect(getInitials('Muhammad bin Ali')).toBe('MA');
    expect(getInitials('Raj a/l Kumar')).toBe('RK');
    expect(getInitials('Priya a/p Nathan')).toBe('PN');
  });

  it('skips the short forms too — bte, bt, b., s/o and d/o', () => {
    expect(getInitials('Siti bte Osman')).toBe('SO');
    expect(getInitials('Nor bt Hassan')).toBe('NH');
    expect(getInitials('Ali b. Ahmad')).toBe('AA');
    expect(getInitials('Ravi s/o Muthu')).toBe('RM');
    expect(getInitials('Devi d/o Rajan')).toBe('DR');
  });

  it('skips the joining words however they are capitalised — “Muhammad Bin Ali” is MA, “Siti BINTI Osman” is SO', () => {
    expect(getInitials('Muhammad Bin Ali')).toBe('MA');
    expect(getInitials('Siti BINTI Osman')).toBe('SO');
  });

  it('writes them in capitals and ignores extra spaces — “  siti   aminah ” is SA', () => {
    expect(getInitials('  siti   aminah ')).toBe('SA');
  });
});
