
/* A skin is only data: colours, line, corner marks, back. Card layouts and drawings are shared. */
const SKINS = {
  antica:{name:'Antica',desc:'Stampa popolare su carta ingiallita: inchiostro scuro, colori pieni, nessun numero, come un mazzo vero.',
    paper:'#F1E3C2',edge:'#CDB98C',ink:'#2A1D14',line:1.25,red:'#BF3A27',yellow:'#E2A72E',blue:'#2F5F8A',green:'#47773F',skin:'#EFC9A0',white:'#F8EED6',brown:'#7A4A28',index:false,frame:true,filter:'url(#rough)',back:'weave'},
  gioco:{name:'Da gioco',desc:'Gli stessi disegni, più puliti e vivi, con il valore nell’angolo: le figure dicono ½ e la matta ha la stella.',
    paper:'#FFFDF6',edge:'#D9D3C2',ink:'#1D2430',line:.95,red:'#D6322B',yellow:'#F5B921',blue:'#1F6FB8',green:'#2E8B4A',skin:'#F6CFA8',white:'#FFFFFF',brown:'#8A5228',index:true,frame:false,back:'lattice'},
  salotto:{name:'Salotto',desc:'Senza contorni, con pochi colori presi dal tavolo dell’app: verde panno, oro, mattone. Numero grande.',
    paper:'#F8F8F5',edge:'#DADBD3',ink:'#1A2620',line:0,red:'#A9472F',yellow:'#C9A445',blue:'#2F5560',green:'#1E5B3A',skin:'#E3BE98',white:'#E8E0CC',brown:'#5B3B26',index:true,big:true,frame:false,back:'deco'}
};
const at=(x,y,s,c,r=0)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${c}</g>`;
const p=(d,f)=>`<path d="${d}" fill="${f}"/>`;
const c=(x,y,r,f)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;

/* suit marks, centred on 0,0 */
const PIP={
  denari(k){let o=c(0,0,17,k.yellow)+c(0,0,13.4,k.white);
    for(let i=0;i<8;i++)o+=`<g transform="rotate(${i*45})">${p('M0 -3 C4.6 -6 3.6 -11 0 -13 C-3.6 -11 -4.6 -6 0 -3Z',i%2?k.red:k.yellow)}</g>`;
    return o+c(0,0,4,k.blue)},
  coppe(k){return p('M-5 6 L5 6 L4 11 C9 12 11 14 11 17 L-11 17 C-11 14 -9 12 -4 11Z',k.yellow)
    +p('M-14 -11 C-14 3 -8 8 0 8 C8 8 14 3 14 -11Z',k.red)
    +p('M-14 -4 C-10 0 10 0 14 -4 L12.8 .5 C8 4 -8 4 -12.8 .5Z',k.yellow)
    +`<ellipse cx="0" cy="-11" rx="14" ry="4.6" fill="${k.blue}"/>`+c(0,11.4,2.6,k.green)},
  spade(k){return p('M-3.4 12 L-4.2 -22 L0 -31 L4.2 -22 L3.4 12Z',k.blue)
    +p('M-.7 10 L-.9 -21 L0 -25 L.9 -21 L.7 10Z',k.white)
    +p('M-11 10 C-6 13 6 13 11 10 L11.5 14.5 C6 17 -6 17 -11.5 14.5Z',k.yellow)
    +p('M-2.4 16 L2.4 16 L2.4 26 L-2.4 26Z',k.red)+c(0,28.5,3.4,k.yellow)},
  bastoni(k){return p('M-3 31 C-5 18 -3 8 -6 -4 C-9 -15 -7 -27 0 -31 C7 -27 9 -15 6 -4 C4 8 5 18 3 31Z',k.green)
    +p('M-6 -8 L-11 -13 L-8.4 -16 L-5.6 -13Z',k.green)+p('M5 2 L10.5 -2 L11.4 2 L4.4 8Z',k.green)+p('M-4 12 L-9 9 L-9.4 13 L-3.6 17Z',k.green)
    +c(-1.6,-20,1.9,k.yellow)+c(2,-9,1.9,k.yellow)+c(-.6,3,1.7,k.yellow)+c(.6,17,1.5,k.yellow)+p('M-3.4 27 L3.4 27 L3.2 31 L-3.2 31Z',k.red)}
};
const LONG=s=>s==='spade'||s==='bastoni';
const ROUND={2:[[50,46],[50,120]],3:[[50,33],[50,83],[50,133]],4:[[29,44],[71,44],[29,122],[71,122]],5:[[29,38],[71,38],[50,83],[29,128],[71,128]],
 6:[[29,34],[71,34],[29,83],[71,83],[29,132],[71,132]],7:[[29,30],[71,30],[50,56.5],[29,83],[71,83],[29,133],[71,133]]};
const TALL={2:[[50,45],[50,121]],3:[[30,45],[70,45],[50,121]],4:[[30,46],[70,46],[30,120],[70,120]],5:[[26,42],[74,42],[50,83],[26,124],[74,124]],
 6:[[24,46],[50,46],[76,46],[24,120],[50,120],[76,120]],7:[[20,46],[40,46],[60,46],[80,46],[26,120],[50,120],[74,120]]};

const face=(x,y,k,s=1)=>at(x,y,s,c(-3.3,-.8,1.05,k.ink)+c(3.3,-.8,1.05,k.ink)
  +`<path d="M-5.4 -3.4 Q-3.3 -4.8 -1.6 -3.4 M1.6 -3.4 Q3.3 -4.8 5.4 -3.4 M0 -1 L-.9 2.4 L.6 2.6" fill="none" stroke="${k.ink}" stroke-width=".8" stroke-linecap="round"/>`
  +`<path d="M-2 4.8 Q0 6 2 4.8" fill="none" stroke="${k.red}" stroke-width="1.3" stroke-linecap="round"/>`);
const held=(s,k,x,y)=>LONG(s)?at(x,y,1.12,PIP[s](k)):at(x,y-6,.86,PIP[s](k));

function re(s,k){
  let o=p('M36 61 C20 70 17 112 13 154 L87 154 C83 112 80 70 64 61Z',k.red)
   +p('M39 60 L61 60 L72 154 L28 154Z',k.blue)
   +p('M45 60 L55 60 L59 154 L41 154Z',k.yellow);
  for(let y=78;y<150;y+=14)o+=p(`M50 ${y-4.5} L54 ${y} L50 ${y+4.5} L46 ${y}Z`,k.red);
  o+=p('M28 146 L72 146 L73 154 L27 154Z',k.white);
  for(let x=33;x<72;x+=8.5)o+=p(`M${x} 148 L${x+1.4} 152 L${x-1.4} 152Z`,k.ink);
  o+=p('M36 97 L64 97 L65 103 L35 103Z',k.green)+c(50,100,3.2,k.yellow);
  // left hand on the belt
  o+=p('M63 62 C76 66 81 82 74 92 C69 98 62 98 57 96 L57 89 C64 89 67 86 66 80 C65 74 62 72 60 70Z',k.red)+p('M59 87.6 L63 88.6 L62.4 97.4 L58.4 96.6Z',k.white)+`<ellipse cx="55.6" cy="92.4" rx="4" ry="3.6" fill="${k.skin}"/>`;
  o+=held(s,k,20,50);
  // right arm raised with the suit
  o+=p('M37 62 C31 66 29 71 27 75 L20 68 L15 74 C19 85 28 88 34 83 C38 79 40 74 41 70Z',k.red)+p('M23.4 65.4 L17.6 73 L14 70 L20 62.4Z',k.white)+`<ellipse cx="17.6" cy="65" rx="4.4" ry="4" fill="${k.skin}"/>`;
  // ermine collar
  o+=p('M34 62 C40 54 60 54 66 62 C62 72 38 72 34 62Z',k.white);
  for(const [x,y] of [[41,63],[47,66],[53,66],[59,63]])o+=p(`M${x} ${y-2} L${x+1.3} ${y+2} L${x-1.3} ${y+2}Z`,k.ink);
  o+=p('M38.4 40 C34 48 35 58 40 61 L60 61 C65 58 66 48 61.6 40Z',k.brown)+`<ellipse cx="50" cy="44" rx="10.4" ry="12" fill="${k.skin}"/>`
   +p('M39.6 45 C39 58 45 67 50 68 C55 67 61 58 60.4 45 C58 51 54.4 48.6 50 48.4 C45.6 48.6 42 51 39.6 45Z',k.brown)
   +face(50,43,k)
   +p('M37 36 L34 17 L42.4 25 L50 13 L57.6 25 L66 17 L63 36 C55 32.4 45 32.4 37 36Z',k.yellow)
   +c(34,16.6,2.3,k.red)+c(50,12,2.6,k.red)+c(66,16.6,2.3,k.red)+c(50,29,2.5,k.blue)+c(42.4,30.6,1.7,k.red)+c(57.6,30.6,1.7,k.red);
  return o}
function fante(s,k){
  let o=p('M39 100 L49.4 100 L48 140 L39 140Z',k.red)+p('M50.6 100 L61 100 L61 140 L52 140Z',k.yellow)
   +p('M38 134 L49 134 L48.6 148 L49 154 L30 154 C30 149 36 148 38 146Z',k.brown)+p('M51 134 L62 134 L62 146 C64 148 70 149 70 154 L51 154 L51.4 148Z',k.brown)
   +p('M62 62 C76 74 80 98 76 122 L64 112Z',k.green)
   +p('M38 60 L62 60 L62 88 L68 111 L32 111 L38 88Z',k.blue)
   +p('M46 60 L54 60 L55 111 L45 111Z',k.yellow);
  for(let y=68;y<86;y+=7)o+=c(50,y,1.6,k.red);
  o+=p('M32 105 L68 105 L69 112 L31 112Z',k.red)+p('M37.6 86 L62.4 86 L62.8 92 L37.2 92Z',k.red)+c(50,89,2.8,k.yellow)
   +p('M61 61 C72 66 75 80 69 89 L61 95 L57 89 L62 83 C64 78 62 73 59 70Z',k.blue)+`<ellipse cx="58.6" cy="93" rx="4" ry="3.7" fill="${k.skin}"/>`
   +held(s,k,20,54)
   +p('M39 61 C32 66 30 71 28 76 L21 70 L16 76 C20 87 29 89 35 84 C39 80 41 76 42 71Z',k.blue)+p('M24.4 67.4 L18.6 75 L15 72 L21 64.4Z',k.yellow)+`<ellipse cx="18.6" cy="67.4" rx="4.4" ry="4" fill="${k.skin}"/>`
   +p('M40 60 C44 65 56 65 60 60 L58 56 L42 56Z',k.white)
   +p('M39.6 36 C35 44 35 54 39 57 L44 56 L56 56 L61 57 C65 54 65 44 60.4 36Z',k.brown)+`<ellipse cx="50" cy="45" rx="9.6" ry="11.2" fill="${k.skin}"/>`+face(50,45,k)
   +p('M60 30 C68 26 76 14 74 8 C64 8 56 16 55 28Z',k.white)+p('M35 37 C36 24 46 21 53 22 C61 23 65 30 65 37 C56 33 44 33 35 37Z',k.red)+p('M33 38 C42 32.6 58 32.6 67 38 L66 41 C57 37 43 37 34 41Z',k.yellow);
  return o}
function cavallo(s,k){
  const h=k.white,o2=k.big?'#CFC5AB':k.white;
  let o=p('M80 100 C95 101 95 124 90 140 C84 134 86 118 77 110Z',k.brown)
   +p('M62 114 L60 134 L55 149 L51 154 L63 154 L68 135 L71 114Z',o2)+p('M42 114 L43 149 L38 154 L50 154 L51 114Z',o2)
   +p('M70 110 L75 132 L71 149 L67 154 L79 154 L83 131 L82 108Z',h)+p('M30 108 L17 124 L21 139 L17 143 L26 143 L28 139 L25 126 L42 116Z',h)
   +p('M29 112 C25 101 28 94 27 87 L18 92 C12 93 9 89 11.4 84.6 L23.6 68 L25 60 L30 65 C41 70 45 82 49 92 C58 95 70 92 78 96 C87 101 86 113 80 118 C70 123 56 120 46 121 C37 121 31 118 29 112Z',h)
   +p('M29.6 64 C40 66 47 78 50 91 L44 94 C43 84 38 74 29.6 64Z',k.brown)+c(23.4,76,1.4,k.ink)
   +`<path d="M12 85 L22 82 L28 88 M22 82 L23 71" fill="none" stroke="${k.red}" stroke-width="1.8"/>`
   +p('M46 92 C56 97 68 95 76 95 L76 106 C66 109 56 109 47 106Z',k.red)+p('M47 104 C56 107 66 107 76 104 L76 107.5 C66 110.5 56 110.5 47 107.5Z',k.yellow)
   +p('M66 53 C80 60 88 78 87 98 L70 93Z',k.green)
   +p('M50 52 L69 52 L71 94 L49 94Z',k.blue)+p('M57 52 L62 52 L62.6 94 L56.4 94Z',k.yellow)+p('M48.6 86 L71 86 L71.4 92 L48.4 92Z',k.red)
   +p('M52 92 L67 92 C66 104 60 110 58 120 L49 120 C50 108 51 100 52 92Z',k.yellow)+p('M49 118 L58.6 118 L57.6 130 L41 131 C41 127 47 126 48.6 124Z',k.brown)
   +held(s,k,22,34).replace('scale(0.86)','scale(.78)').replace('scale(1.12)','scale(.92)')
   +p('M52 53 C44 56 40 58 36 60 L27 48 L21.4 53 C26 66 34 72 42 70 L54 66Z',k.blue)+p('M29.6 47 L22.4 53 L19.6 49.4 L26.8 43.4Z',k.yellow)+`<ellipse cx="22.4" cy="46" rx="4.2" ry="3.8" fill="${k.skin}"/>`
   +p('M51 52 C55 57 64 57 68 52 L66 48 L53 48Z',k.white)
   +p('M50 30 C46 37 47 46 50 49 L69 49 C73 46 73 37 69 30Z',k.brown)+`<ellipse cx="59" cy="38" rx="8.7" ry="10" fill="${k.skin}"/>`+face(58.6,38,k,.92)
   +p('M67 24 C75 22 83 14 82 7 C72 6 65 12 63 21Z',k.red)+p('M47 31 C47 19 55 17 60 17 C67 17 71 23 71.4 31 C64 27.4 54 27.4 47 31Z',k.green)+p('M45 32 C53 27 66 27 73.4 32 L72.4 34.8 C65 31 54 31 46 34.8Z',k.yellow);
  return o}
function asso(s,k){
  if(s!=='denari')return LONG(s)?at(50,83,2.1,PIP[s](k)):at(50,83,2.3,PIP[s](k));
  // two-headed eagle with the coin on its chest
  const half=p('M46 62 C38 52 34 40 20 34 C22 40 20 42 14 42 C17 48 15 51 10 52 C14 57 13 61 8 63 C14 67 14 71 10 75 C17 77 18 81 15 86 C22 86 25 89 24 95 C32 92 40 90 46 84Z',k.ink)
   +p('M42 70 C36 62 30 54 22 49 M41 78 C33 72 26 67 17 65 M42 85 C35 82 30 80 22 80','none').replace('fill="none"',`fill="none" stroke="${k.yellow}" stroke-width="1.6"`)
   +p('M50 64 C42 58 46 46 41 42 C38 40 35 42 30 45 C31 38 35 33 41 33 C49 33 51 44 50 52Z',k.ink)+p('M32 42 L25 46.4 L33 45.6Z',k.yellow)+c(39.6,37.8,1.3,k.yellow)
   +p('M46 110 L36 128 L29 130 M36 128 L34 135 M36 128 L41 134','none').replace('fill="none"',`fill="none" stroke="${k.yellow}" stroke-width="2.4" stroke-linecap="round"`);
  return half+`<g transform="matrix(-1 0 0 1 100 0)">${half}</g>`+p('M40 104 L60 104 L66 138 L58 132 L50 143 L42 132 L34 138Z',k.ink)
   +p('M40 28 L38 17 L45 22 L50 14 L55 22 L62 17 L60 28Z',k.yellow)+c(50,19.4,1.8,k.red)+at(50,88,1.42,PIP.denari(k))}
function tre(k){ // 3 di bastoni: the big moustached mask
  return at(50,83,2.05,PIP.bastoni(k))+at(50,83,1.95,PIP.bastoni(k),38)+at(50,83,1.95,PIP.bastoni(k),-38)
   +p('M31 72 L29 57 L39 64 C46 60 54 60 61 64 L71 57 L69 72 C73 88 63 104 50 106 C37 104 27 88 31 72Z',k.yellow)
   +c(41.6,77,4.6,k.white)+c(58.4,77,4.6,k.white)+c(42,77.6,2.1,k.ink)+c(58,77.6,2.1,k.ink)
   +p('M35 71 C39 67 44 68 47 72 L46 74.4 C43 71 39 71 36 74Z',k.ink)+p('M65 71 C61 67 56 68 53 72 L54 74.4 C57 71 61 71 64 74Z',k.ink)
   +p('M50 76 L54.6 87 L45.4 87Z',k.red)+p('M50 88 C44 86 35 88 27 95 C36 97 45 96 50 92 C55 96 64 97 73 95 C65 88 56 86 50 88Z',k.brown)
   +p('M42.6 97 C47 99.6 53 99.6 57.4 97 C56 103 44 103 42.6 97Z',k.red)}
function back(k){
  let o='';
  if(k.back==='weave'){o=`<rect x="8" y="8" width="84" height="150" rx="3" fill="${k.blue}"/><g stroke="${k.paper}" stroke-width=".9" fill="none">`;
    for(let y=14;y<158;y+=9)for(let x=14;x<92;x+=9)o+=`<path d="M${x-3} ${y}h6M${x} ${y-3}v6"/>`;o+=`</g><rect x="12" y="12" width="76" height="142" rx="2" fill="none" stroke="${k.paper}" stroke-width="1.4"/>`}
  if(k.back==='lattice'){o=`<clipPath id="lc"><rect x="8" y="8" width="84" height="150" rx="5"/></clipPath><g clip-path="url(#lc)"><rect width="100" height="166" fill="${k.red}"/><g stroke="${k.white}" stroke-width="1.3">`;
    for(let i=-170;i<110;i+=11)o+=`<path d="M${i} 0l166 166M${i+166} 0l-166 166"/>`;o+=`</g></g><rect x="8" y="8" width="84" height="150" rx="5" fill="none" stroke="${k.red}" stroke-width="2.4"/>`+c(50,83,19,k.white)+at(50,83,.95,PIP.denari(k))}
  if(k.back==='deco'){o=`<rect x="0" y="0" width="100" height="166" rx="7" fill="${k.green}"/><g fill="none" stroke="${k.yellow}"><rect x="7" y="7" width="86" height="152" rx="4" stroke-width="1.2"/>`;
    for(let r=9;r<=44;r+=7)o+=`<path d="M50 ${83-r*1.5}L${50+r*.84} 83L50 ${83+r*1.5}L${50-r*.84} 83Z" stroke-width="${r===9?2:1}"/>`;o+=`</g>`+c(50,83,3.4,k.yellow)}
  return o}
function card(id,s,v){
  const k=SKINS[id];let a='';
  if(!s)a=back(k);
  else if(v===1)a=asso(s,k);
  else if(v===3&&s==='bastoni')a=tre(k);
  else if(v<=7)a=(LONG(s)?TALL:ROUND)[v].map(([x,y])=>at(x,y,LONG(s)?(v===2?1.12:v===3?1.12:1.02):(v===2?1.4:v===3?1.25:v===4?1.2:v===7?.86:.96),PIP[s](k))).join('');
  else a=v===8?fante(s,k):v===9?cavallo(s,k):re(s,k);
  const marks=k.index&&s;
  // with corner marks the picture shrinks a little to leave them room
  const t=marks?(k.big?'translate(50 91) scale(.76) translate(-50 -83)':'translate(50 85) scale(.8) translate(-50 -83)'):v>=8?'translate(50 83) scale(.95) translate(-50 -83)':'translate(50 83) scale(.92) translate(-50 -83)';
  const txt=v>=8?'½':v,fs=k.big?30:23,font=k.big?"'Bodoni Moda',Georgia,serif":'Figtree,sans-serif',wt=k.big?800:800,col=k.big?({denari:'#94731F',coppe:k.red,spade:k.blue,bastoni:k.green})[s]:k.ink;
  const matta=s==='denari'&&v===7;
  let m='';
  if(marks){m=`<text x="${k.big?7:6}" y="${k.big?28:21}" font-family="${font}" font-weight="${wt}" font-size="${fs}" fill="${col}">${txt}</text>`;
    if(!k.big)m+=`<text transform="rotate(180 50 83)" x="6" y="21" font-family="${font}" font-weight="${wt}" font-size="${fs}" fill="${col}">${txt}</text>`;
    if(k.big)m+=at(88,16,LONG(s)?.36:.46,PIP[s](k));
    if(matta)m+=at(k.big?33:27,k.big?17:13,k.big?.8:.8,p('M0 -8 L2.3 -2.6 L8 -2.2 L3.6 1.5 L5 7.2 L0 4.1 L-5 7.2 L-3.6 1.5 L-8 -2.2 L-2.3 -2.6Z',k.red))}
  const names=['','Asso','Due','Tre','Quattro','Cinque','Sei','Sette','Fante','Cavallo','Re'];
  const label=s?`${names[v]} di ${s}`:'Dorso';
  return `<svg viewBox="0 0 100 166" role="img" aria-label="${label}"><rect x=".5" y=".5" width="99" height="165" rx="7" fill="${k.paper}" stroke="${k.edge}"/>`
   +(k.frame&&s?`<rect x="4.5" y="4.5" width="91" height="157" rx="4" fill="none" stroke="${k.ink}" stroke-width=".8"/>`:'')
   +`<g ${s?`transform="${t}"`:''} ${k.line&&s?`stroke="${k.ink}" stroke-width="${k.line}" stroke-linejoin="round"`:''} ${k.filter?`filter="${k.filter}"`:''}>${a}</g>${m}</svg>`}

