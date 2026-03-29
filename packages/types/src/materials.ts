export interface PaintPreset {
  id: string;
  name: string;
  hex: string;
  palette: 'neutrals' | 'warm' | 'cool' | 'bold';
  brandName?: string;
}

export interface FloorPreset {
  id: string;
  name: string;
  type: 'hardwood' | 'tile' | 'carpet' | 'concrete' | 'laminate';
  subtype: string;
  thumbnail: string;
  textureSetId: string;
  realWorldScale: number; // meters per texture repeat
}

export interface TextureSet {
  id: string;
  albedoUrl: string;
  normalUrl: string;
  roughnessUrl: string;
  aoUrl: string;
}
