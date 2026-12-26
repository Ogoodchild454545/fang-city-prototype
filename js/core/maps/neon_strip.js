// Built-in map "Neon Strip" (velvet). v0.26.2 high-angle bird's-eye painted street.
export const NEON_STRIP = {
  "format": "fang-city-map",
  "version": 2,
  "id": "neon_strip",
  "name": "Neon Strip",
  "w": 12,
  "h": 5,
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
    "aaaaaaaaaaaa"
  ],
  "props": [
    "............",
    "............",
    "............",
    ".....BB.....",
    "............"
  ],
  "spawn": [
    "PPP.........",
    "P.........EE",
    "PPP.......EE",
    "PPP.......EE",
    "P.........EE"
  ],
  "objects": [
    {
      "k": "sedan",
      "x": 1,
      "y": 1,
      "dir": "E",
      "hue": "blue"
    },
    {
      "k": "sedan",
      "x": 8,
      "y": 4,
      "dir": "E",
      "hue": "black"
    },
    {
      "k": "bus_shelter",
      "x": 3,
      "y": 0,
      "dir": "E",
      "hue": ""
    },
    {
      "k": "bus_shelter",
      "x": 4,
      "y": 0,
      "dir": "E",
      "hue": ""
    },
    {
      "k": "skip",
      "x": 1,
      "y": 4,
      "dir": "E",
      "hue": "yellow"
    },
    {
      "k": "skip",
      "x": 2,
      "y": 4,
      "dir": "E",
      "hue": "yellow"
    }
  ],
  "backdrop": {
    "src": "assets/maps/neon_strip_backdrop.webp",
    "w": 1600,
    "h": 900,
    "origin": [
      72,
      166
    ],
    "u": [
      126,
      0
    ],
    "v": [
      0,
      109
    ],
    "spriteScale": 2.65,
    "bakedProps": [
      "sedan",
      "sedan2",
      "sedanWreck",
      "sedanWreck2",
      "bus_shelter",
      "skip",
      "barrier"
    ]
  },
  "notes": "Bird's-eye Neon Strip (v0.26.2): steep 65-degree top-down painted UK high street with five baked cover props aligned to a clean 12x5 orthogonal street grid."
};
