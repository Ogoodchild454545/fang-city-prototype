// Built-in map "Neon Strip" (velvet). v0.26.0 painted-backdrop street.
export const NEON_STRIP = {
  "format": "fang-city-map",
  "version": 2,
  "id": "neon_strip",
  "name": "Neon Strip",
  "w": 12,
  "h": 6,
  "theme": "velvet",
  "env": {
    "time": "night",
    "weather": "rain"
  },
  "ground": [
    "pppppppppppp",
    "aaaaaaaaaaaa",
    "aaaaaaaaaaaa",
    "aaaaaaaaaaaa",
    "aaaaaaaaaaaa",
    "pppppppppppp"
  ],
  "props": [
    "......b.....",
    "............",
    "....B.......",
    "............",
    ".......b....",
    "............"
  ],
  "spawn": [
    "PPP.........",
    "..P.......EE",
    "PPP.......EE",
    "..P........E",
    "PP........EE",
    "............"
  ],
  "objects": [
    {
      "k": "sedan",
      "x": 0,
      "y": 1,
      "dir": "E",
      "hue": "blue"
    },
    {
      "k": "sedan",
      "x": 9,
      "y": 3,
      "dir": "E",
      "hue": "taxi"
    },
    {
      "k": "bus_shelter",
      "x": 5,
      "y": 0,
      "dir": "E",
      "hue": ""
    },
    {
      "k": "skip",
      "x": 0,
      "y": 3,
      "dir": "E",
      "hue": "yellow"
    }
  ],
  "backdrop": {
    "src": "assets/maps/neon_strip_backdrop.webp",
    "w": 2060,
    "h": 1280,
    "origin": [
      110,
      252
    ],
    "u": [
      162,
      23.4
    ],
    "v": [
      -13.5,
      120
    ],
    "spriteScale": 3.3
  },
  "notes": "Painted Neon Strip: one backdrop image, shops along the back pavement, a 12x6 street grid aligned to the kerbs."
};
