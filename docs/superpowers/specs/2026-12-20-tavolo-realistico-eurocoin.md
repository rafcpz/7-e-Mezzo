# Riferimento: il componente `EuroCoin` dell'utente

Componente SVG proposto dall'utente nella sessione cloud (20 dicembre 2026), conservato qui come
modello per le facce delle monete (vedi "Facce delle monete" in
`2026-12-20-tavolo-realistico-design.md`). **Non va usato così com'è** nell'app: le monete restano
dipinte su canvas da `coinArt.ts`. Se ne prendono:

- l'impaginazione della faccia comune: cifra grande scura a sinistra, tre linee verticali e la
  scritta EURO/CENT a destra, 12 stelle sul bordo (nascoste dove c'è la cifra);
- il colore scuro del testo per ogni metallo (`text` nelle palette);
- diametri e metalli, che coincidono già con i nostri.

Da non prendere: la cifra a due caratteri che copre la "C" di CENT ("50ENT"); la luce disegnata
nella faccia (gradiente diagonale e ellisse di riflesso), perché ruoterebbe con la moneta.

È salvato come Markdown e non come `.tsx` perché `tsc` controlla ogni `.tsx` del progetto.

```tsx
import React from 'react';

export type EuroValue = 200 | 100 | 50 | 20 | 10 | 5 | 2 | 1; // Valore in centesimi

interface EuroCoinProps {
  value: EuroValue;
  /** Fattore di scala: 1 = dimensioni reali in mm (es. 2.2 = 2€ da ~56px) */
  scale?: number;
}

const COIN_SPECS: Record<
  EuroValue,
  {
    diameterMm: number;
    label: string;
    subLabel: string;
    type: 'bimetallic-2e' | 'bimetallic-1e' | 'nordic-gold' | 'copper';
  }
> = {
  200: { diameterMm: 25.75, label: '2', subLabel: 'EURO', type: 'bimetallic-2e' },
  100: { diameterMm: 23.25, label: '1', subLabel: 'EURO', type: 'bimetallic-1e' },
  50:  { diameterMm: 24.25, label: '50', subLabel: 'CENT', type: 'nordic-gold' },
  20:  { diameterMm: 22.25, label: '20', subLabel: 'CENT', type: 'nordic-gold' },
  10:  { diameterMm: 19.75, label: '10', subLabel: 'CENT', type: 'nordic-gold' },
  5:   { diameterMm: 21.25, label: '5', subLabel: 'CENT', type: 'copper' },
  2:   { diameterMm: 18.75, label: '2', subLabel: 'CENT', type: 'copper' },
  1:   { diameterMm: 16.25, label: '1', subLabel: 'CENT', type: 'copper' },
};

export function EuroCoin({ value, scale = 2.4 }: EuroCoinProps) {
  const spec = COIN_SPECS[value];
  const size = Math.round(spec.diameterMm * scale);
  const uid = `coin-${value}`;

  // Palette metalliche realistiche
  const palettes = {
    'bimetallic-2e': {
      outerStart: '#F2F4F7',
      outerMid: '#CBD2D9',
      outerEnd: '#8E99A4',
      innerStart: '#F9E076',
      innerMid: '#D4AF37',
      innerEnd: '#9A7B1C',
      stroke: '#6E7781',
      text: '#4A3B09',
    },
    'bimetallic-1e': {
      outerStart: '#F9E076',
      outerMid: '#D4AF37',
      outerEnd: '#9A7B1C',
      innerStart: '#F2F4F7',
      innerMid: '#CBD2D9',
      innerEnd: '#8E99A4',
      stroke: '#7D6314',
      text: '#323F4B',
    },
    'nordic-gold': {
      outerStart: '#FCE588',
      outerMid: '#DFB638',
      outerEnd: '#9C7A16',
      innerStart: '#FCE588',
      innerMid: '#DFB638',
      innerEnd: '#9C7A16',
      stroke: '#80620E',
      text: '#4D3B06',
    },
    copper: {
      outerStart: '#E8A87C',
      outerMid: '#C36A3A',
      outerEnd: '#7D3B19',
      innerStart: '#E8A87C',
      innerMid: '#C36A3A',
      innerEnd: '#7D3B19',
      stroke: '#612B10',
      text: '#3D1907',
    },
  };

  const p = palettes[spec.type];
  const isBimetallic = spec.type.startsWith('bimetallic');

  // Calcolo posizioni delle 12 stelle lungo l'anello esterno
  const stars = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * 30 - 90) * (Math.PI / 180);
    const r = 41.5;
    return {
      x: 50 + r * Math.cos(angle),
      y: 50 + r * Math.sin(angle),
    };
  });

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`Moneta da ${spec.label} ${spec.subLabel}`}
      style={{ display: 'inline-block', filter: 'drop-shadow(0px 2px 3px rgba(0,0,0,0.35))' }}
    >
      <defs>
        {/* Gradiente metallico diagonale */}
        <linearGradient id={`${uid}-outer`} x1="15%" y1="15%" x2="85%" y2="85%">
          <stop offset="0%" stopColor={p.outerStart} />
          <stop offset="50%" stopColor={p.outerMid} />
          <stop offset="100%" stopColor={p.outerEnd} />
        </linearGradient>

        <linearGradient id={`${uid}-inner`} x1="20%" y1="10%" x2="80%" y2="90%">
          <stop offset="0%" stopColor={p.innerStart} />
          <stop offset="55%" stopColor={p.innerMid} />
          <stop offset="100%" stopColor={p.innerEnd} />
        </linearGradient>

        {/* Riflesso speculare sul bordo */}
        <linearGradient id={`${uid}-rim`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.75" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.45" />
        </linearGradient>
      </defs>

      {/* Disco base esterno */}
      <circle cx="50" cy="50" r="48" fill={`url(#${uid}-outer)`} stroke={p.stroke} strokeWidth="1.5" />

      {/* Bordo in rilievo (doppio anello lucido/ombra) */}
      <circle cx="50" cy="50" r="45.5" fill="none" stroke={`url(#${uid}-rim)`} strokeWidth="2.5" />
      <circle cx="50" cy="50" r="44" fill="none" stroke="#000000" strokeOpacity="0.2" strokeWidth="0.8" />

      {/* Nucleo interno per monete bimetalliche (1€ e 2€) */}
      {isBimetallic && (
        <>
          <circle cx="50" cy="50" r="33.5" fill={`url(#${uid}-inner)`} />
          <circle cx="50" cy="50" r="33.5" fill="none" stroke="#000000" strokeOpacity="0.3" strokeWidth="1" />
          <circle cx="50" cy="50" r="32.7" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.7" />
        </>
      )}

      {/* Le 12 stelle europee lungo il bordo (interrotte a sinistra dove c'è la cifra) */}
      {stars.map((pos, idx) => {
        // Nasconde le stelle nella zona sinistra occupata dal numero grande
        if (pos.x < 24 && pos.y > 28 && pos.y < 72) return null;
        return (
          <polygon
            key={idx}
            points="0,-2.3 0.65,-0.7 2.3,-0.7 0.95,0.35 1.45,2 0,1 -1.45,2 -0.95,0.35 -2.3,-0.7 -0.65,-0.7"
            transform={`translate(${pos.x}, ${pos.y})`}
            fill={p.text}
            opacity="0.75"
          />
        );
      })}

      {/* Linee verticali stilizzate sullo sfondo (come sulle monete vere) */}
      <g stroke={p.text} strokeOpacity="0.22" strokeWidth="1">
        <line x1="63" y1="22" x2="63" y2="78" />
        <line x1="68" y1="19" x2="68" y2="81" />
        <line x1="73" y1="22" x2="73" y2="78" />
      </g>

      {/* Cifra posizionata a sinistra con effetto rilievo (ombra chiara sotto + testo scuro) */}
      <g transform="translate(15, 0)">
        {/* Luce inferiore del rilievo */}
        <text
          x={spec.label.length > 1 ? '4' : '8'}
          y="63.2"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontSize={spec.label.length > 1 ? '34' : '42'}
          fontWeight="900"
          fill="#FFFFFF"
          opacity="0.55"
        >
          {spec.label}
        </text>
        {/* Cifra principale */}
        <text
          x={spec.label.length > 1 ? '4' : '8'}
          y="62"
          fontFamily="system-ui, -apple-system, sans-serif"
          fontSize={spec.label.length > 1 ? '34' : '42'}
          fontWeight="900"
          fill={p.text}
        >
          {spec.label}
        </text>
      </g>

      {/* Scritta EURO / CENT a destra */}
      <text
        x="71"
        y="53"
        textAnchor="middle"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="8.5"
        fontWeight="800"
        letterSpacing="0.5"
        fill={p.text}
      >
        {spec.subLabel}
      </text>

      {/* Riflesso diagonale lucido sopra tutta la moneta */}
      <ellipse
        cx="38"
        cy="28"
        rx="24"
        ry="12"
        transform="rotate(-28 38 28)"
        fill="#FFFFFF"
        opacity="0.16"
        pointerEvents="none"
      />
    </svg>
  );
}
```
