// What things are called.
const NAMES = {
  1: 'Stone', 2: 'Grass block', 3: 'Dirt', 4: 'Cobblestone', 5: 'Planks', 6: 'Sand', 7: 'Gravel', 8: 'Log', 9: 'Leaves', 10: 'Glass', 11: 'Coal ore', 12: 'Iron ore', 13: 'Gold ore', 14: 'Diamond ore',
  25: 'Crafting table', 26: 'Furnace', 28: 'Torch', 29: 'Tall grass', 30: 'Red flower', 31: 'Yellow flower', 32: 'Snowy grass', 33: 'Cactus', 34: 'Sandstone', 35: 'Chest', 36: 'Sapling', 37: 'Bed', 49: 'Door', 57: 'Wool', 58: 'Ladder', 62: 'Fence', 63: 'Fence gate',
  64: 'Stick', 65: 'Coal', 66: 'Iron ingot', 67: 'Gold ingot', 68: 'Diamond', 69: 'Apple', 70: 'Raw pork', 71: 'Cooked pork', 72: 'Rotten meat', 73: 'Bucket', 74: 'Water bucket', 75: 'Raw mutton', 76: 'Cooked mutton', 77: 'Wheat seeds', 78: 'Wheat', 79: 'Bread', 117: 'Arrow', 118: 'Bow', 140: 'String', 141: 'Feather', 142: 'Flint', 143: 'Raw chicken', 144: 'Cooked chicken', 145: 'Shears', 146: 'Egg', 147: 'Wooden slab', 148: 'Cobblestone slab', 149: 'Stone slab', 150: 'Wooden stairs', 151: 'Cobblestone stairs', 152: 'Stone stairs',
}
const TIERS = ['Wooden', 'Stone', 'Iron', 'Golden', 'Diamond'], CLASSES = ['pickaxe', 'shovel', 'axe', 'sword']
const METALS = ['Iron', 'Golden', 'Diamond'], PIECES = ['helmet', 'chestplate', 'leggings', 'boots']
export const nameOf = (id) => id >= 112 && id < 117 ? `${TIERS[id - 112]} hoe` : id >= 100 && id < 112 ? `${METALS[id - 100 >> 2]} ${PIECES[id - 100 & 3]}` : id >= 80 && id < 100 ? `${TIERS[id - 80 >> 2]} ${CLASSES[id - 80 & 3]}` : NAMES[id] ?? ''
