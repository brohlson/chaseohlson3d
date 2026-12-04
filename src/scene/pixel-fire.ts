const palette: Record<string, string> = {
  X: '#6d3037',
  R: '#e74837',
  O: '#ff832c',
  Y: '#ffc63d',
  W: '#fff2a0',
  S: '#95745d',
};

const frames = [
  [
    '.............',
    '.............',
    '......Y......',
    '......Y......',
    '....RYYYO....',
    '.....YWY.....',
    '...YYWWWYY...',
    '.....YWY.....',
    '....OYYYO....',
    '......Y......',
    '......O......',
    '.............',
    '.............',
  ],
  [
    '......O......',
    '..Y...R...O..',
    '.....ORO.....',
    '...OOROROX...',
    '.R..RYYYOR..O',
    '..ROYYWYYRR..',
    'RROYWWWWWYOR.',
    '..ROYYWYYOR..',
    '...ORYYYOR...',
    '..ROORORROR..',
    '.....R.R.....',
    '.O...O....R..',
    '.............',
  ],
  [
    '...Y.....O...',
    '......R......',
    'O..R.....R..O',
    '....RXORX....',
    '..RXYOOYORX..',
    '...RYWWYOR...',
    '.RXOYWWYOXR..',
    '..ROYYYYOR...',
    '...XXRRXX....',
    'O..R.X.X.R..O',
    '...R.....R...',
    '..Y...R...O..',
    '.............',
  ],
  [
    '....S...R....',
    '..R...S...O..',
    '.........R...',
    '.O..S...S...R',
    '...S..XS.....',
    '.....SS.XS...',
    '..R.XS.X...O.',
    '.....X..X....',
    '...S..SX..R..',
    '.R......S....',
    '..........R..',
    '.....O.......',
    '.............',
  ],
];

export function createFireSprites() {
  return frames.map((rows) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 13;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create the explosion sprites.');
    rows.forEach((row, y) =>
      Array.from(row).forEach((pixel, x) => {
        const color = palette[pixel];
        if (!color) return;
        context.fillStyle = color;
        context.fillRect(x, y, 1, 1);
      }),
    );
    return canvas;
  });
}
