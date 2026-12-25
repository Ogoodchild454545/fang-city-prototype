// Built-in map "Neon Strip" (velvet). v0.26.1 painted-backdrop street with baked props and occlusion cutouts.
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
    "......b.....",
    "............",
    "....B.......",
    "............",
    "............"
  ],
  "spawn": [
    "PPP.........",
    "..P.......EE",
    "PPP.......EE",
    "..P........E",
    "PPP......EEE"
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
      "x": 4,
      "y": 0,
      "dir": "E",
      "hue": ""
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
    },
    {
      "k": "skip",
      "x": 1,
      "y": 3,
      "dir": "E",
      "hue": "yellow"
    }
  ],
  "backdrop": {
    "src": "assets/maps/neon_strip_backdrop.webp",
    "w": 1600,
    "h": 900,
    "origin": [
      32,
      148
    ],
    "u": [
      130,
      21.8
    ],
    "v": [
      -15,
      103
    ],
    "spriteScale": 2.75,
    "bakedProps": [
      "sedan",
      "sedan2",
      "sedanWreck",
      "sedanWreck2",
      "bus_shelter",
      "skip",
      "barrier"
    ],
    "cutouts": [
      {
        "src": "assets/maps/neon_strip_occ_bus_shelter.webp",
        "x": 566,
        "y": 199,
        "w": 218,
        "h": 161,
        "sortY": 345
      },
      {
        "src": "assets/maps/neon_strip_occ_sedan.webp",
        "x": 17,
        "y": 273,
        "w": 250,
        "h": 121,
        "sortY": 365
      },
      {
        "src": "assets/maps/neon_strip_occ_barrier.webp",
        "x": 518,
        "y": 453,
        "w": 173,
        "h": 100,
        "sortY": 530
      },
      {
        "src": "assets/maps/neon_strip_occ_skip.webp",
        "x": 15,
        "y": 463,
        "w": 233,
        "h": 167,
        "sortY": 565
      },
      {
        "src": "assets/maps/neon_strip_occ_taxi.webp",
        "x": 1173,
        "y": 607,
        "w": 323,
        "h": 159,
        "sortY": 750
      }
    ]
  },
  "notes": "Painted Neon Strip (v0.26.1): cohesive street scene with props baked in, pixel-exact depth cutouts, and a 12x5 invisible street grid clear of the foreground bollards."
};
