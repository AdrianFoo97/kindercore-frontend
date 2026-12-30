import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import ToyShelf from '../../pages/teacherHome/ToyShelf.js';

// Staff Home → the identity card's toy shelf: on a High Performer's gold card the band, its floor and the arch's hollow
// turn gold; every toy (the house, its roof and door, the rainbow, the ball) keeps its colour.

/** The shelf's look: the band, the floor, the arch's hollow, and every toy's colour. */
const shelf = (gold: boolean) => {
  const root = render(<ToyShelf gold={gold} />).container.firstElementChild as HTMLElement;
  const [floor, house, roof, door, arch, ball] = [...root.children] as HTMLElement[];
  const bands = [...arch.children].map(b => (b as HTMLElement).style.background);
  return {
    band: root.style.background, floor: floor.style.background, hollow: bands[3],
    toys: [house.style.background, roof.style.borderBottom, door.style.background, ...bands.slice(0, 3), ball.style.background],
    hidden: root.getAttribute('aria-hidden'),
  };
};

describe('Staff Home — the toy shelf on a High Performer’s gold card', () => {
  it('turns the band, the floor and the arch’s hollow gold, and keeps every toy’s colour', () => {
    const violet = shelf(false);
    const gold = shelf(true);
    expect(violet.band).toBe('linear-gradient(to bottom, #f3efff, #faf8ff)');
    expect(gold.band.toLowerCase()).toBe('linear-gradient(to bottom, #fef7dc, #fffbeb)');
    expect([gold.floor, gold.hollow]).toEqual(['rgb(251, 233, 183)', 'rgb(254, 248, 225)']);
    expect([violet.floor, violet.hollow]).toEqual(['rgb(235, 228, 255)', 'rgb(245, 241, 255)']);
    expect(gold.toys).toEqual(violet.toys);
    expect(gold.toys.every(Boolean)).toBe(true);
    expect([violet.hidden, gold.hidden]).toEqual(['true', 'true']);
  });
});
