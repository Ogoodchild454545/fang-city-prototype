// Built-in map "Neon Strip" (velvet). v0.26.3 tight bird's-eye painted street.
export const NEON_STRIP = {
  "format": "fang-city-map",
  "version": 2,
  "id": "neon_strip",
  "name": "Neon Strip",
  "w": 14,
  "h": 6,
  "theme": "velvet",
  "env": {
    "time": "night",
    "weather": "rain"
  },
  "ground": [
    "pppppppppppppp",
    "aaaaaaaaaaaaaa",
    "aaaaaaaaaaaaaa",
    "aaaaaaaaaaaaaa",
    "aaaaaaaaaaaaaa",
    "aaaaaaaaaaaaaa"
  ],
  "props": [
    "..............",
    "..............",
    "..............",
    "..............",
    "......BB......",
    ".............."
  ],
  "spawn": [
    "PPP...........",
    "P...........EE",
    "PPP.........EE",
    "PPP.........EE",
    "PPP.........EE",
    "P............E"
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
      "x": 10,
      "y": 5,
      "dir": "E",
      "hue": "black"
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
      "x": 1,
      "y": 5,
      "dir": "E",
      "hue": "yellow"
    },
    {
      "k": "skip",
      "x": 2,
      "y": 5,
      "dir": "E",
      "hue": "yellow"
    }
  ],
  "backdrop": {
    "src": "assets/maps/neon_strip_backdrop.webp",
    "w": 1600,
    "h": 900,
    "origin": [
      114,
      176
    ],
    "u": [
      98,
      0
    ],
    "v": [
      0,
      88
    ],
    "spriteScale": 2.35,
    "bakedProps": [
      "sedan",
      "sedan2",
      "sedanWreck",
      "sedanWreck2",
      "bus_shelter",
      "skip",
      "barrier"
    ],
    "propRects": [
      {
        "tiles": [
          [
            4,
            0
          ],
          [
            5,
            0
          ]
        ],
        "rect": [
          478,
          176,
          686,
          286
        ]
      },
      {
        "tiles": [
          [
            1,
            1
          ],
          [
            2,
            1
          ]
        ],
        "rect": [
          205,
          262,
          424,
          362
        ]
      },
      {
        "tiles": [
          [
            1,
            5
          ],
          [
            2,
            5
          ]
        ],
        "rect": [
          210,
          596,
          412,
          704
        ]
      },
      {
        "tiles": [
          [
            6,
            4
          ],
          [
            7,
            4
          ]
        ],
        "rect": [
          698,
          553,
          906,
          616
        ]
      },
      {
        "tiles": [
          [
            10,
            5
          ],
          [
            11,
            5
          ]
        ],
        "rect": [
          1098,
          596,
          1344,
          704
        ]
      }
    ]
  },
  "notes": "Bird's-eye Neon Strip (v0.26.3): steep 65-degree top-down UK high street on a tight 14x6 orthogonal grid with exact propRects edge-hugging."
};
