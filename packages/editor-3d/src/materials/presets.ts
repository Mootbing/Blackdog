import type { PaintPreset, FloorPreset } from '@blackdog/types';

export const PAINT_PRESETS: PaintPreset[] = [
  // Neutrals
  { id: 'sw-7006', name: 'Extra White', hex: '#f1ede3', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'sw-7008', name: 'Alabaster', hex: '#ede6d5', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'sw-7012', name: 'Creamy', hex: '#e9dfc7', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'sw-7015', name: 'Repose Gray', hex: '#c2bfb8', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'sw-7016', name: 'Mindful Gray', hex: '#b4ada5', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'sw-7029', name: 'Agreeable Gray', hex: '#cec5b4', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'sw-7036', name: 'Accessible Beige', hex: '#c6b9a3', palette: 'neutrals', brandName: 'Sherwin-Williams' },
  { id: 'bm-oc-17', name: 'White Dove', hex: '#ede6d5', palette: 'neutrals', brandName: 'Benjamin Moore' },
  { id: 'bm-oc-20', name: 'Pale Oak', hex: '#ddd3c0', palette: 'neutrals', brandName: 'Benjamin Moore' },
  { id: 'bm-hc-172', name: 'Revere Pewter', hex: '#c1b5a1', palette: 'neutrals', brandName: 'Benjamin Moore' },
  { id: 'bm-2163-40', name: 'Balboa Mist', hex: '#d1cabc', palette: 'neutrals', brandName: 'Benjamin Moore' },
  { id: 'bm-2111-60', name: 'Barren Plain', hex: '#cfc7b8', palette: 'neutrals', brandName: 'Benjamin Moore' },
  { id: 'neutral-pure-white', name: 'Pure White', hex: '#ffffff', palette: 'neutrals' },

  // Warm
  { id: 'sw-6106', name: 'Kilim Beige', hex: '#c4a882', palette: 'warm', brandName: 'Sherwin-Williams' },
  { id: 'sw-6119', name: 'Antique White', hex: '#f2e6d0', palette: 'warm', brandName: 'Sherwin-Williams' },
  { id: 'sw-6126', name: 'Navajo White', hex: '#f0dcc1', palette: 'warm', brandName: 'Sherwin-Williams' },
  { id: 'sw-6128', name: 'Blonde', hex: '#e8d5b5', palette: 'warm', brandName: 'Sherwin-Williams' },
  { id: 'sw-6340', name: 'Biscuit', hex: '#e3c9a6', palette: 'warm', brandName: 'Sherwin-Williams' },
  { id: 'bm-2162-50', name: 'Sandy White', hex: '#e8dcc5', palette: 'warm', brandName: 'Benjamin Moore' },
  { id: 'bm-hc-35', name: 'Powell Buff', hex: '#d7bf98', palette: 'warm', brandName: 'Benjamin Moore' },
  { id: 'warm-terracotta', name: 'Terracotta', hex: '#c87941', palette: 'warm' },
  { id: 'warm-rust', name: 'Rust', hex: '#b7542e', palette: 'warm' },
  { id: 'warm-peach', name: 'Peach Fuzz', hex: '#f5c5a3', palette: 'warm' },
  { id: 'warm-salmon', name: 'Salmon', hex: '#e8967a', palette: 'warm' },
  { id: 'warm-blush', name: 'Blush', hex: '#e8c4b4', palette: 'warm' },

  // Cool
  { id: 'sw-6217', name: 'Topsail', hex: '#d5e0e0', palette: 'cool', brandName: 'Sherwin-Williams' },
  { id: 'sw-6218', name: 'Tradewind', hex: '#b0c7c7', palette: 'cool', brandName: 'Sherwin-Williams' },
  { id: 'sw-6219', name: 'Rain', hex: '#9ab4b5', palette: 'cool', brandName: 'Sherwin-Williams' },
  { id: 'sw-6230', name: 'Rainstorm', hex: '#506266', palette: 'cool', brandName: 'Sherwin-Williams' },
  { id: 'sw-6244', name: 'Naval', hex: '#2e3e50', palette: 'cool', brandName: 'Sherwin-Williams' },
  { id: 'bm-hc-158', name: 'Newburyport Blue', hex: '#4a6173', palette: 'cool', brandName: 'Benjamin Moore' },
  { id: 'bm-2163-50', name: 'Silver Satin', hex: '#c9c3b5', palette: 'cool', brandName: 'Benjamin Moore' },
  { id: 'cool-slate', name: 'Slate Blue', hex: '#7b96a8', palette: 'cool' },
  { id: 'cool-ice', name: 'Ice Blue', hex: '#d4e5ed', palette: 'cool' },
  { id: 'cool-sage', name: 'Sage', hex: '#b2bda0', palette: 'cool' },
  { id: 'cool-eucalyptus', name: 'Eucalyptus', hex: '#8ba48a', palette: 'cool' },
  { id: 'cool-mint', name: 'Mint', hex: '#c1dbc9', palette: 'cool' },
  { id: 'cool-seafoam', name: 'Seafoam', hex: '#a8d5c2', palette: 'cool' },

  // Bold
  { id: 'bold-navy', name: 'Deep Navy', hex: '#1a2744', palette: 'bold' },
  { id: 'bold-emerald', name: 'Emerald', hex: '#2e7d5b', palette: 'bold' },
  { id: 'bold-forest', name: 'Forest Green', hex: '#2d4a2e', palette: 'bold' },
  { id: 'bold-burgundy', name: 'Burgundy', hex: '#6b1d32', palette: 'bold' },
  { id: 'bold-charcoal', name: 'Charcoal', hex: '#36454f', palette: 'bold' },
  { id: 'bold-black', name: 'Tricorn Black', hex: '#2b2b2b', palette: 'bold', brandName: 'Sherwin-Williams' },
  { id: 'bold-mustard', name: 'Mustard', hex: '#d4a843', palette: 'bold' },
  { id: 'bold-plum', name: 'Plum', hex: '#5e3a5e', palette: 'bold' },
  { id: 'bold-teal', name: 'Deep Teal', hex: '#1a5e5e', palette: 'bold' },
  { id: 'bold-coral', name: 'Coral', hex: '#e25a3e', palette: 'bold' },
  { id: 'bold-marigold', name: 'Marigold', hex: '#e8a832', palette: 'bold' },
  { id: 'bold-cobalt', name: 'Cobalt', hex: '#1a3f8c', palette: 'bold' },
  { id: 'bold-ochre', name: 'Ochre', hex: '#c47e2c', palette: 'bold' },
];

export const FLOOR_PRESETS: FloorPreset[] = [
  // Hardwood
  { id: 'hw-white-oak', name: 'White Oak', type: 'hardwood', subtype: 'White Oak', thumbnail: '/assets/floors/white-oak.jpg', textureSetId: 'floor-white-oak', realWorldScale: 0.8 },
  { id: 'hw-red-oak', name: 'Red Oak', type: 'hardwood', subtype: 'Red Oak', thumbnail: '/assets/floors/red-oak.jpg', textureSetId: 'floor-red-oak', realWorldScale: 0.8 },
  { id: 'hw-walnut', name: 'Walnut', type: 'hardwood', subtype: 'Walnut', thumbnail: '/assets/floors/walnut.jpg', textureSetId: 'floor-walnut', realWorldScale: 0.8 },
  { id: 'hw-maple', name: 'Maple', type: 'hardwood', subtype: 'Maple', thumbnail: '/assets/floors/maple.jpg', textureSetId: 'floor-maple', realWorldScale: 0.8 },
  { id: 'hw-cherry', name: 'Cherry', type: 'hardwood', subtype: 'Cherry', thumbnail: '/assets/floors/cherry.jpg', textureSetId: 'floor-cherry', realWorldScale: 0.8 },
  { id: 'hw-hickory', name: 'Hickory', type: 'hardwood', subtype: 'Hickory', thumbnail: '/assets/floors/hickory.jpg', textureSetId: 'floor-hickory', realWorldScale: 0.8 },
  { id: 'hw-bamboo', name: 'Bamboo', type: 'hardwood', subtype: 'Bamboo', thumbnail: '/assets/floors/bamboo.jpg', textureSetId: 'floor-bamboo', realWorldScale: 0.6 },
  { id: 'hw-herringbone', name: 'Herringbone Oak', type: 'hardwood', subtype: 'Herringbone', thumbnail: '/assets/floors/herringbone.jpg', textureSetId: 'floor-herringbone', realWorldScale: 1.0 },
  { id: 'hw-chevron', name: 'Chevron Walnut', type: 'hardwood', subtype: 'Chevron', thumbnail: '/assets/floors/chevron.jpg', textureSetId: 'floor-chevron', realWorldScale: 1.0 },

  // Tile
  { id: 'tile-marble-white', name: 'White Marble', type: 'tile', subtype: 'Marble', thumbnail: '/assets/floors/marble-white.jpg', textureSetId: 'floor-marble-white', realWorldScale: 0.6 },
  { id: 'tile-marble-black', name: 'Black Marble', type: 'tile', subtype: 'Marble', thumbnail: '/assets/floors/marble-black.jpg', textureSetId: 'floor-marble-black', realWorldScale: 0.6 },
  { id: 'tile-subway', name: 'Subway Tile', type: 'tile', subtype: 'Subway', thumbnail: '/assets/floors/subway.jpg', textureSetId: 'floor-subway', realWorldScale: 0.3 },
  { id: 'tile-hexagon', name: 'Hexagon', type: 'tile', subtype: 'Hexagon', thumbnail: '/assets/floors/hexagon.jpg', textureSetId: 'floor-hexagon', realWorldScale: 0.5 },
  { id: 'tile-terracotta', name: 'Terracotta', type: 'tile', subtype: 'Terracotta', thumbnail: '/assets/floors/terracotta.jpg', textureSetId: 'floor-terracotta', realWorldScale: 0.4 },
  { id: 'tile-porcelain', name: 'Porcelain', type: 'tile', subtype: 'Porcelain', thumbnail: '/assets/floors/porcelain.jpg', textureSetId: 'floor-porcelain', realWorldScale: 0.6 },
  { id: 'tile-slate', name: 'Slate', type: 'tile', subtype: 'Slate', thumbnail: '/assets/floors/slate.jpg', textureSetId: 'floor-slate', realWorldScale: 0.5 },
  { id: 'tile-checkerboard', name: 'Checkerboard', type: 'tile', subtype: 'Checkerboard', thumbnail: '/assets/floors/checkerboard.jpg', textureSetId: 'floor-checkerboard', realWorldScale: 0.6 },

  // Carpet
  { id: 'carpet-berber', name: 'Berber', type: 'carpet', subtype: 'Berber', thumbnail: '/assets/floors/berber.jpg', textureSetId: 'floor-berber', realWorldScale: 0.5 },
  { id: 'carpet-plush', name: 'Plush', type: 'carpet', subtype: 'Plush', thumbnail: '/assets/floors/plush.jpg', textureSetId: 'floor-plush', realWorldScale: 0.5 },
  { id: 'carpet-sisal', name: 'Sisal', type: 'carpet', subtype: 'Sisal', thumbnail: '/assets/floors/sisal.jpg', textureSetId: 'floor-sisal', realWorldScale: 0.4 },

  // Concrete
  { id: 'concrete-polished', name: 'Polished Concrete', type: 'concrete', subtype: 'Polished', thumbnail: '/assets/floors/concrete-polished.jpg', textureSetId: 'floor-concrete-polished', realWorldScale: 1.0 },
  { id: 'concrete-brushed', name: 'Brushed Concrete', type: 'concrete', subtype: 'Brushed', thumbnail: '/assets/floors/concrete-brushed.jpg', textureSetId: 'floor-concrete-brushed', realWorldScale: 1.0 },

  // Laminate
  { id: 'lam-light-oak', name: 'Light Oak Laminate', type: 'laminate', subtype: 'Light Oak', thumbnail: '/assets/floors/lam-light-oak.jpg', textureSetId: 'floor-lam-light-oak', realWorldScale: 0.8 },
  { id: 'lam-gray', name: 'Gray Laminate', type: 'laminate', subtype: 'Gray', thumbnail: '/assets/floors/lam-gray.jpg', textureSetId: 'floor-lam-gray', realWorldScale: 0.8 },
  { id: 'lam-dark-walnut', name: 'Dark Walnut Laminate', type: 'laminate', subtype: 'Dark Walnut', thumbnail: '/assets/floors/lam-dark-walnut.jpg', textureSetId: 'floor-lam-dark-walnut', realWorldScale: 0.8 },
];
