// Shared constants for Sunset Cove Kart Clash: canvas size, race format, kart roster, item table.
export const W = 1280, H = 720;
export const LAPS = 3;
export const TRACK_WIDTH = 196;
export const RACERS = [
  { name: 'YOU',   color: '#ff4757', dark: '#b71f31', helmet: '#ffe66d' },
  { name: 'MIRA',  color: '#2ed573', dark: '#159a4c', helmet: '#ffffff' },
  { name: 'KOBO',  color: '#1e90ff', dark: '#0f5fb8', helmet: '#ffd32a' },
  { name: 'SABLE', color: '#a55eea', dark: '#6c2fb8', helmet: '#ff9ff3' },
  { name: 'PIKO',  color: '#ffa502', dark: '#c46a00', helmet: '#2f3542' },
  { name: 'NAMI',  color: '#00d2d3', dark: '#00979a', helmet: '#ffffff' },
  { name: 'BRUNO', color: '#eccc68', dark: '#b8860b', helmet: '#ff4757' },
  { name: 'ZELDA', color: '#ff6b9d', dark: '#c2185b', helmet: '#54a0ff' },
];
export const ITEMS = {
  turbo:  { label: 'TURBO',       icon: '»', color: '#ff9f1a' },
  shield: { label: 'SHIELD',      icon: '◉', color: '#54a0ff' },
  slick:  { label: 'SLICK',       icon: '●', color: '#57606f' },
  spark:  { label: 'SPARK',       icon: '✦', color: '#f9ca24' },
  triple: { label: 'TRIPLE TURBO',icon: '»»', color: '#ff6b81' },
};
export const CONTROLS_LINE = 'Arrows / WASD drive · SHIFT or SPACE drift · E / ENTER use item · P pause · M mute';
