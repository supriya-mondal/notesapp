export const KEEP_COLORS = [
  { id: 'default', label: 'Default', light: '#ffffff', dark: '#202124', lightBorder: '#e0e0e0', darkBorder: '#5f6368' },
  { id: 'coral', label: 'Coral', light: '#faafa8', dark: '#77172e', lightBorder: '#f69a92', darkBorder: '#8c223c' },
  { id: 'peach', label: 'Peach', light: '#f39f76', dark: '#692b17', lightBorder: '#eb8d60', darkBorder: '#7c3620' },
  { id: 'sand', label: 'Sand', light: '#fff8b8', dark: '#7c4a03', lightBorder: '#f1e899', darkBorder: '#915908' },
  { id: 'mint', label: 'Mint', light: '#e2f6d3', dark: '#264d3b', lightBorder: '#cbe6b8', darkBorder: '#32634c' },
  { id: 'sage', label: 'Sage', light: '#b4ddd3', dark: '#0c625d', lightBorder: '#9dcfc3', darkBorder: '#167670' },
  { id: 'fog', label: 'Fog', light: '#d4e4ed', dark: '#256377', lightBorder: '#bdd2de', darkBorder: '#31768c' },
  { id: 'storm', label: 'Storm', light: '#aeccdc', dark: '#284255', lightBorder: '#97bacd', darkBorder: '#36566e' },
  { id: 'dusk', label: 'Dusk', light: '#d3bfdb', dark: '#472e5b', lightBorder: '#c1a8cb', darkBorder: '#5a3d72' },
  { id: 'blossom', label: 'Blossom', light: '#f6e2dd', dark: '#6c394f', lightBorder: '#e8ccc5', darkBorder: '#804660' },
  { id: 'clay', label: 'Clay', light: '#e9e3d4', dark: '#4b443a', lightBorder: '#d7cfbc', darkBorder: '#60584c' },
  { id: 'chalk', label: 'Chalk', light: '#efeff1', dark: '#232427', lightBorder: '#dcdce0', darkBorder: '#3c3e43' },
];

export const KEEP_COLOR_MAP = Object.fromEntries(KEEP_COLORS.map((c) => [c.id, c]));

export function getNoteColorStyle(colorId, theme) {
  const color = KEEP_COLOR_MAP[colorId] || KEEP_COLOR_MAP.default;
  const isDark = theme === 'dark';
  return {
    backgroundColor: isDark ? color.dark : color.light,
    borderColor: isDark ? color.darkBorder : color.lightBorder,
  };
}
