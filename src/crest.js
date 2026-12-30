// Team badges and the head-to-head banner, drawn as SVG so they stay sharp at any size.
import { TEAMS } from './teams.js';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
// One emblem per team, in a 48 by 58 shield.
const EMBLEMS = [
  '<path d="M10 24 24 12l14 12v7L24 19 10 31zM10 37l14-12 14 12v7L24 32 10 44z"/>', // Blue: chevrons
  '<path d="M12 34a12 12 0 0 1 24 0zM22.500 10h3v8h-3zM10 17l2.200-2 5 6-2.200 2zM38 17l-2.200-2-5 6 2.200 2zM10 37h28v3H10zM15 43h18v3H15z"/>', // Coral: sunset
  '<path d="M10 17l7 8 7-12 7 12 7-8-3 19H13zM13 39h22v4H13z"/>', // Gold: crown
  '<path d="M28 9 13 31h9l-3 17 16-23h-9z"/>', // Purple: lightning
  '<path d="M8 21c5-6 11-6 16 0s11 6 16 0v6c-5 6-11 6-16 0s-11-6-16 0zM8 33c5-6 11-6 16 0s11 6 16 0v4c-5 6-11 6-16 0s-11-6-16 0z"/>', // Teal: waves
  '<path d="M24 9l4.700 10.500L40 20.700l-8.500 7.600L34 39.500l-10-5.800-10 5.800 2.500-11.200L8 20.700l11.300-1.200z"/>', // Black: star
  '<path d="M7 41 19 19l6 10 5-7 11 19zM19 9l1.800 3.700 4 .6-2.900 2.800.7 4-3.600-1.900-3.600 1.900.7-4-2.900-2.800 4-.6z"/>', // White: peaks
  '<path d="M25 8c1 9 12 13 12 25a13 13 0 0 1-26 0c0-6 3-10 6-14 0 4 1 6 3 8 3-6 1-12 5-19z"/>', // Pink: flame
];
export function crest(t) {
  const { color, kit } = TEAMS[t], trim = hex(kit.trim);
  return `<svg class="crest" viewBox="0 0 48 58" aria-hidden="true"><path d="M3 3h42v27c0 13-11 20-21 25C14 50 3 43 3 30z" fill="${color}"/><path d="M24 3h21v27c0 13-11 20-21 25z" fill="#000" opacity=".2"/><g fill="${trim}">${EMBLEMS[t]}</g><path d="M3 3h42v27c0 13-11 20-21 25C14 50 3 43 3 30z" fill="none" stroke="${trim}" stroke-width="4"/></svg>`;
}
export const colors = (t) => `--team:${TEAMS[t].color};--ink:${TEAMS[t].ink}`;
/** `notes` is a line under each name: a score, or nothing. `winner` is a team, or undefined. */
export function duel(sides, notes = [], winner) {
  const half = (t, i) => `<div style="${colors(t)}" class="${winner != null && winner !== t ? 'lost' : ''}">${crest(t)}<p><b>${TEAMS[t].name}</b>${notes[i] ? `<em>${notes[i]}</em>` : ''}</p></div>`;
  return `<div class="duel">${half(sides[0], 0)}${half(sides[1], 1)}<i></i></div>`;
}
const ICONS = {
  versus: '<path d="M4 4h5l19 20-4 4L4 9zM28 4h-5l-6 6.400 4.600 4.800L28 9zM10.400 17.400 4 24l4 4 7-6z"/>',
  trophy: '<path d="M9 3h14v3h5v4c0 4-3 6.500-6 7-1 2-2.500 3.300-4.500 3.800V25H22v4H10v-4h4.500v-4.200C12.500 20.300 11 19 10 17c-3-.5-6-3-6-7V6h5zm0 6H7v1c0 1.500.8 2.700 2 3.400zm14 0v4.400c1.200-.7 2-1.900 2-3.400V9z"/>',
  batter: '<circle cx="13" cy="6.500" r="4.500"/><path d="M8 13h10l3 6 4-3 1.800 2.300L20 24l-3-4v11h-3.500v-8h-1V31H9V20z"/><path d="M24.500 15 29.500 3 32 4l-4.500 12.500z"/>',
  star: '<path d="M16 2l4.300 9.300 10.200 1.200-7.500 7 2 10.100L16 24.500l-9 5.100 2-10.100-7.500-7 10.200-1.200z"/>',
  bat: '<path d="M27.500 2 30 4.500l-6 6.500 1 1.500L11 27.500c-2 2-5.500 1.500-7-.2-1.600-1.600-2-4.800 0-6.800L18.500 7l1.500 1zM25 22a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>',
  nets: '<path d="M3 3h26v26h-3V6H6v23H3z"/><path d="M10 6h1.500v17H10zM15.300 6h1.500v17h-1.500zM20.600 6h1.500v17h-1.500zM6 10h20v1.500H6zM6 15.300h20v1.500H6zM6 20.600h20v1.500H6z" opacity=".6"/><circle cx="16" cy="26" r="4"/>',
  day: '<circle cx="16" cy="16" r="6.500"/><path d="M14.700 2h2.600v5h-2.600zM14.700 25h2.600v5h-2.600zM2 14.700h5v2.600H2zM25 14.700h5v2.600h-5zM5.200 7 7 5.200l3.600 3.600-1.800 1.800zM21.400 23.200l1.800-1.800 3.600 3.600-1.800 1.800zM25 5.200 26.800 7l-3.600 3.600-1.800-1.800zM8.800 21.400l1.800 1.800L7 26.800 5.200 25z"/>',
  night: '<path d="M19 3a13 13 0 1 0 10 18.500A11 11 0 0 1 19 3z"/>',
  play: '<path d="M7 3l21 13L7 29z"/>',
};
export const icon = (name) => `<svg class="ico" viewBox="0 0 32 32" aria-hidden="true">${ICONS[name]}</svg>`;
