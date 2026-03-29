// Wall paint color presets organized by palette category
export const WALL_COLORS = [
  // Neutrals
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Cream', hex: '#FFFDD0' },
  { name: 'Ivory', hex: '#FFFFF0' },
  { name: 'Linen', hex: '#FAF0E6' },
  { name: 'Warm Gray', hex: '#9E9E9E' },
  { name: 'Cool Gray', hex: '#B0BEC5' },
  { name: 'Light Gray', hex: '#D3D3D3' },
  { name: 'Charcoal', hex: '#36454F' },
  { name: 'Greige', hex: '#C2B9A7' },
  // Warm tones
  { name: 'Soft Peach', hex: '#FFDAB9' },
  { name: 'Blush', hex: '#F5C6C6' },
  { name: 'Terracotta', hex: '#E2725B' },
  { name: 'Warm Sand', hex: '#E6C9A8' },
  { name: 'Honey', hex: '#EB9605' },
  { name: 'Dusty Rose', hex: '#DCAE96' },
  { name: 'Sienna', hex: '#A0522D' },
  { name: 'Apricot', hex: '#FBCEB1' },
  // Cool tones
  { name: 'Sky Blue', hex: '#87CEEB' },
  { name: 'Powder Blue', hex: '#B0E0E6' },
  { name: 'Soft Mint', hex: '#B2DFDB' },
  { name: 'Sage', hex: '#B2AC88' },
  { name: 'Seafoam', hex: '#93E9BE' },
  { name: 'Lavender', hex: '#E6E6FA' },
  { name: 'Pale Lilac', hex: '#DCD0FF' },
  { name: 'Steel Blue', hex: '#4682B4' },
  // Bold accents
  { name: 'Navy', hex: '#000080' },
  { name: 'Forest Green', hex: '#228B22' },
  { name: 'Burgundy', hex: '#800020' },
  { name: 'Mustard', hex: '#E1AD01' },
  { name: 'Deep Teal', hex: '#008080' },
] as const;

export type WallColor = (typeof WALL_COLORS)[number];

// Floor material presets with representative colors
export const FLOOR_MATERIALS = [
  { name: 'Hardwood Oak', color: '#DEB887' },
  { name: 'Hardwood Walnut', color: '#5C4033' },
  { name: 'White Tile', color: '#F5F5F5' },
  { name: 'Dark Tile', color: '#424242' },
  { name: 'Concrete', color: '#BDBDBD' },
  { name: 'Carpet Beige', color: '#D2B48C' },
  { name: 'Carpet Gray', color: '#808080' },
] as const;

export type FloorMaterial = (typeof FLOOR_MATERIALS)[number];
