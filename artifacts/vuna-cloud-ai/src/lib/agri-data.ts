export const provinces = ['Bulawayo', 'Harare', 'Manicaland', 'Mashonaland Central', 'Mashonaland East', 'Mashonaland West', 'Masvingo', 'Matabeleland North', 'Matabeleland South', 'Midlands'];

/** Crops grown commercially or by smallholders in Zimbabwe, grouped loosely by type. */
export const crops = [
  // Grains and cereals
  'Maize', 'Wheat', 'Barley', 'Sorghum', 'Pearl millet', 'Finger millet', 'Rice',
  // Oilseeds and legumes
  'Soybeans', 'Groundnuts', 'Sunflower', 'Sugar beans', 'Cowpeas', 'Bambara nuts',
  // Cash and industrial crops
  'Tobacco', 'Cotton', 'Sugarcane', 'Paprika', 'Coffee', 'Tea',
  // Vegetables
  'Tomatoes', 'Potatoes', 'Sweet potatoes', 'Onions', 'Cabbage', 'Leafy greens', 'Butternut', 'Peppers', 'Carrots', 'Green beans', 'Garlic',
  // Fruit and nuts
  'Citrus', 'Avocados', 'Macadamia', 'Bananas', 'Mangoes', 'Blueberries', 'Apples',
];

export const growthStages = ['Land preparation', 'Planted', 'Emergence', 'Vegetative', 'Flowering', 'Fruit / grain fill', 'Maturity', 'Harvested'];
export const soilTypes = ['Sandy', 'Sandy loam', 'Loam', 'Clay loam', 'Red clay', 'Heavy clay', 'Kalahari sand', 'Granitic loam'];
export const irrigationTypes = ['Rain-fed', 'Drip', 'Overhead sprinkler', 'Centre pivot', 'Furrow', 'Micro-sprinkler'];

/** Approximate province centres, used to suggest a province from a map click. */
export const provinceCentres: Array<[string, number, number]> = [
  ['Bulawayo', -20.15, 28.58],
  ['Harare', -17.83, 31.05],
  ['Manicaland', -19.2, 32.4],
  ['Mashonaland Central', -16.8, 31.4],
  ['Mashonaland East', -18.0, 31.9],
  ['Mashonaland West', -17.4, 29.9],
  ['Masvingo', -20.6, 31.0],
  ['Matabeleland North', -18.6, 27.4],
  ['Matabeleland South', -21.0, 29.2],
  ['Midlands', -19.3, 29.8],
];

export function nearestProvince(latitude: number, longitude: number): string {
  let best = provinceCentres[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const centre of provinceCentres) {
    const distance = (centre[1] - latitude) ** 2 + (centre[2] - longitude) ** 2;
    if (distance < bestDistance) { best = centre; bestDistance = distance; }
  }
  return best[0];
}
