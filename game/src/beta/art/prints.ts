/**
 * Arrival print studies. Match the game's 156 × 96 block and ink-bleed filter.
 * Coordinates describe the little plate on an arrival slip. Keep its paper visible at the edges.
 */
const ink='#243639', pine='#244742', spruce='#386152', moss='#8e9a47', wheat='#edb350',
  rust='#b94126', pale='#ffeac0', wood='#9d5432', dark='#603829', blue='#477580';
const shape=(fill:string,d:string,edge='',w=1.15)=>`<path d="${d}" fill="${fill}" stroke="${edge||'none'}" stroke-width="${w}"/>`;
const stroke=(colour:string,d:string,w=1.2)=>shape('none',d,colour,w);
const dot=(x:number,y:number,r:number,c:string)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const at=(x:number,y:number,scale:number,art:string,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${art}</g>`;
const repeat=(n:number,f:(i:number)=>string)=>Array.from({length:n},(_,i)=>f(i)).join('');

function fir(x:number,y:number,h:number,c=pine,angle=0){
  return at(x,y,h/60,shape(c,'M0-60 5-44 2-46 10-34 5-36 13-24 7-26 16-15 9-17 18-7 2-10 1 1H-1L-2-10-16-7-11-14-14-13-7-24-12-23-4-36-9-34-3-46-5-44Z'),angle);
}
function flight(x:number,y:number,s:number){
  return at(x,y,s,shape(ink,'M-11-4Q-4-5 0-1Q6-7 13-5Q5-3 0 3Q-4-1-11-4'));
}
function lake(sun:number,y:number,water=blue,sky='#efd094',ridge='#88a09b'){
  return shape(sky,'M9 61 16 43 11 42 33 26 30 23 52 19 47 16 93 10 83 14 119 13 112 18 139 26 132 27 147 44 140 45 149 61Z')
    +dot(sun,y,18,'#cd492a')
    +shape(pale,'M18 34 43 32 39 30 70 33ZM85 23 105 21 109 18 135 22ZM90 36 127 33 144 36Z')
    +shape(ridge,'M7 56Q24 43 34 48L47 39 61 46 87 34 95 38 109 30 134 44 147 51 144 65H11Z')
    +shape('#52766c','M6 52 33 45Q51 56 69 50T103 46Q126 36 148 55L142 65 14 67Z')
    +repeat(23,i=>fir(10+i*6.1,63,8+(i*7+sun)%16,'#375b50',i%3-2))
    +shape(water,'M4 61 147 60 155 67 147 69 152 73 128 75 144 78 106 83 122 85 78 91 46 89 54 86 21 84 34 80 5 78 14 74 1 71 15 66Z')
    +shape('#264e50','M5 63 142 59 151 65 109 67 135 69 87 72 110 74 65 76 72 72 16 68 36 66Z')
    +stroke('#9ab4a1','M21 70h22m59 6h26M38 83h20m8-3h29m-13 7h14M119 65h25M7 65h22',1.8)
    +stroke(pale,'M18 74h17m1 4h24m6 6h14m-6-7h15m32-4h15M99 80h15M9 70h10',1.31);
}
function ledge(x:number,y:number,s:number,c='#9e9583'){
  return at(x,y,s,shape(ink,'M-54 1-43-7-24-10-19-13 14-13 23-8 39-8 56 2 32 4 38 6-14 7-28 5-47 5Z')
    +shape(c,'M-51 0-39-7-23-8-18-12 11-12 20-7 4-5 25-5 37-7 51 1 13 1 3 4-31 3Z')
    +shape('#585c59','M-47 0-23-6-27-2-6-5-1 2-31 3ZM16-2 38-6 44 1 26 0 29 2 6 2Z')
    +stroke(pale,'M-39-6-22-8-18-11H12M10-5 32-7m-58 7 9-1',1));
}
function cattail(x:number,y:number,s:number,angle:number){
  return at(x,y,s,shape('#506331','M0 0Q-2-18-12-22Q-4-19-2-1L-5-18 0-9 7-24 2-5Q6-14 16-13L2 0Z')
    +stroke(ink,'M0 0Q-2-11 0-35',1.45)+stroke(dark,'M-.4-21 0-32',4.2)
    +stroke(wheat,'M-1.6-23-1-30',.95),angle);
}
const gull=(x:number,y:number,s:number)=>at(x,y,s,
  stroke('#db902f','M-2-1V-9M3-1V-9',1.65)
  +shape('#fff4d4','M-17-14-6-14Q2-15 4-21C7-30 17-25 15-18Q12-4 3-5Q-7-5-17-14Z',ink)
  +shape('#82928e','M-14-13Q-1-17 6-13Q3-7-6-10Z')
  +shape(ink,'M-20-15-6-14-8-10Z')+shape(wheat,'M14-21 22-19 14-17Z',dark,.65)+dot(11,-21,1.25,ink));
function gullRock(){
  return lake(46,30,'#48838c')+ledge(78,68,1.19,'#c8bfab')
    +shape('#f8edc9','M22 61 33 56 49 55 55 51 91 51 108 58 124 59 108 61 93 59 79 64 58 59 35 62Z')
    +gull(41,59,.55)+gull(108,60,.63)+gull(66,58,1.07)+gull(91,63,.42)
    +flight(27,24,.58)+flight(40,19,.4)
    +at(115,24,.84,shape('#fff3d4','M-32-5Q-14-11 0-1 7-12 31-17 16-7 7 3L-1 7-12 5-5 2Z',ink,1.6)
      +shape(ink,'M-32-5-19-8-15-5-23-5ZM31-17 20-8 17-11Z')+dot(3,3,1,ink)+shape(wheat,'M5 4 13 6 4 7Z'),-6);
}
function troutDam(){
  return lake(98,32,'#54867f')+fir(21,62,46)+fir(34,63,32,spruce)
    +shape(dark,'M12 65 44 53 57 36 75 31 95 47 105 58 135 65 113 69 48 69Z',ink)
    +shape(wood,'M40 57 59 39 71 33 95 52 73 47 87 54 67 50 65 57Z')
    +repeat(27,i=>at(40+(i*29)%68,55+Math.sin(i)*6,.74+(i%4)/9,
      stroke(ink,'M-21 0H19',4)+stroke([wheat,'#be7140','#e3a25b'][i%3],'M-20-.5H17',2.1),i%2?24+i%23:-18-i%28))
    +shape('#2b4642','M1 69 14 65 48 60 65 62 88 56 126 58 151 70 107 70 91 64 53 71Z')
    +repeat(12,i=>at(20+9*i,65+3*Math.sin(i),1,stroke('#462f2b','M-12 0H15',5.2)+stroke(hemp,'M-12-1H14',2),i%2?18:-14))
    +stroke(pale,'M40 67q0 8 9 9m-3-9q1 5 9 7M81 66q2 7 11 6m-4-8q2 6 10 6M32 78h22m29-2h21',1.8)
    +cattail(15,73,1.03,-9)+cattail(27,75,.73,15)+cattail(130,72,1.24,-6)+cattail(138,74,.67,14)
    +flight(112,17,.42)+flight(102,11,.29);
}
const hemp='#d39e62';
function dryingRocks(){
  return lake(54,28)+ledge(82,69,1.12)+fir(18,64,37)
    +stroke(ink,'M26 65 44 23 51 62M110 62 118 23 137 66M34 29H128',4.9)
    +stroke(hemp,'M26 64 44 23 51 62M110 62 118 23 137 66M34 28H128',2.1)
    +stroke(wheat,'M39 27h9m-10 4h10m66-4h9m-10 4h11',1.65)
    +stroke(ink,'M42 31q39 11 78-1')
    +shape(rust,'M48 43 54 29 64 26 69 29 74 26 82 29 89 43 83 46 79 38 81 54 57 54 58 38 53 46Z',ink,1.6)
    +stroke('#782f2b','M58 30 57 44M64 28 63 53M73 28 74 53M79 31 79 43M54 34H84M57 42H80M58 50H80',2.55)
    +stroke(hemp,'M68 29V53')+stroke(pale,'M63 27 68 32 74 27')
    +repeat(2,i=>at(91+11*i,35-i,1,shape(pale,'M0 0H7V11L11 13Q12 19 1 16Z',ink)+stroke(rust,'M1 4H6',2.2)+stroke(wood,'M2-3 3 2',2),7))
    +shape(dark,'M90 65 89 56 96 55 98 61 104 63 104 66Z',ink)
    +flight(96,18,.5)+flight(84,14,.32);
}
function otterRock(){
  return lake(66,30,'#356575','#e6cb92','#8d9ea2')+fir(21,63,36)+fir(32,62,48,spruce)+fir(124,64,36,spruce)
    +ledge(76,65,.99)
    +shape('#95562f','M17 61Q41 59 53 47C60 41 62 35 79 36L91 39Q90 22 103 21C119 20 122 41 106 47L100 58 114 61Q116 65 95 64L90 54Q80 58 72 56L65 61 77 64Q74 67 55 64L55 54Q44 64 17 61Z',ink,1.8)
    +shape('#643932','M21 61Q52 54 56 47 70 50 93 46L105 41 99 58 94 50Q77 58 65 54L55 52Q46 62 21 61Z')
    +dot(94,25,4.1,ink)+dot(94,25,2.41,wood)
    +shape('#e9b678','M93 37Q96 31 102 34Q112 28 120 35Q119 42 106 43L99 54Z')
    +dot(109,28,2.23,ink)+dot(108.6,27.4,.76,pale)+dot(118,34,2.51,ink)
    +stroke(ink,'M110 37 125 35m-15 4 15 2M114 38q1 3 3 1',.82)
    +stroke('#d7884b','M58 46q11-10 23-7m-20 8 10-3',1.68)
    +shape('#5c9897','M32 65 52 66 77 78 72 81 48 77Z')+stroke(pale,'M47 68 67 78m-12-9 20 9M46 80h36',1.55)
    +flight(56,21,.63)+flight(71,16,.29);
}

function diggings(){
  return lake(46,32,'#447982','#e8b880')
    +shape('#6d6660','M7 62 23 45 52 41 58 31 75 33 84 25 112 25 141 44 148 65 100 71 49 69Z',ink)
    +shape('#ae8060','M12 59 27 45 52 41 58 32 77 34 81 29 109 26 114 33 78 37 68 48 24 53Z')
    +shape('#383b3a','M13 66 17 61 48 59 59 49 87 46 84 53 109 49 120 62 138 65 114 69 46 71Z')
    +stroke(wheat,'M22 46 51 42 55 40M54 38 58 32 77 34M71 46 84 42 106 40M20 58 40 57',1.6)
    +fir(127,64,46,pine,5)+fir(139,65,34)+fir(114,60,22,spruce)
    +stroke(ink,'M46 65 67 25 87 66M52 53 80 54 58 39H74L52 53M39 58 105 13',5)
    +stroke('#b6532e','M46 65 67 25 87 66M52 53 80 54 58 39H74L52 53M39 58 105 13',2.5)
    +stroke(ink,'M39 55 52 16 105 13V47M51 17 67 26',1.4)
    +dot(104,14,4.64,ink)+dot(104,14,2.47,wheat)
    +shape('#c97739','M94 48H115L112 60 97 59Z',ink,1.7)+stroke(ink,'M95 48 105 41 114 48M98 53H112')
    +shape('#ae7544','M25 51 45 50 42 60 29 61Z',ink)+dot(31,62,3,ink)+dot(41,62,3,ink)
    +stroke(pale,'M29 54 42 53M96 50H112',1.26);
}

function birch(x:number,y:number,s:number,angle:number){
  return at(x,y,s,
    shape(pale,'M-4 1-3-28-12-44-10-46-2-36 0-55 3-56 2-21 10-35 13-34 4-14 4 1Z',ink,1.2)
    +stroke('#56504a','M-3-6H2M1-10H4M-3-15H0M-2-23H2M-3-26H-1M0-34H2M0-40H2M-7-38-9-37M0-49H2',1.6)
    +stroke(ink,'M-2-41-6-50M9-30 19-41M-9-40-17-42M1-48 8-57',1.28)
    +repeat(21,i=>at(15*Math.sin(2.4*i),-39-18*(i%7)/7+2*Math.sin(i),.53+i%4*.14,
      shape(['#b37827','#d49327','#e6ae33','#a49e37',wheat][i%5],'M-7 1-4-2-5-5-1-4 2-8 4-4 9-3 5 1 6 3 0 4-3 6Z'),i*40)),angle);
}
const shelter=(x:number,y:number,s:number)=>at(x,y,s,
  shape(dark,'M-40 0-24-30 17-36 39-4 0 0Z',ink,1.62)
  +shape('#ca863f','M-40-1-24-32 16-37 2-3Z',ink)
  +stroke('#69412f','M-33-3-21-28M-24-5-12-30M-15-4-3-32M-7-5 6-32',1.48)
  +shape(ink,'M2-2 16-34 35-4Z')+stroke(hemp,'M-29-31 23-37M14-40 38 0M21-42-1 1',2.6)
  +shape(rust,'M6-4 9-10 25-11 28-4Z')+stroke(pale,'M14-10 12-4M17-10 15-4')
  +stroke(dark,'M-40-1 38-4',3.2));
function birchPoint(){
  return lake(83,29)+ledge(77,68,1.25)+fir(130,65,41)+fir(15,65,39)
    +shelter(83,61,.57)+birch(39,66,.88,-7)+birch(49,65,.74,12)+birch(119,66,.93,-8)
    +shape(ink,'M11 66 29 59 46 65 63 66 44 71H24ZM91 66 108 61 142 63 149 69 115 70Z')
    +shape(rust,'M81 69 76 63 80 56 83 60 86 50 91 60 94 58 92 67Z',dark)
    +shape(wheat,'M83 69 82 62 85 64 87 58 90 66Z')
    +stroke(ink,'M75 67 94 70M77 71 92 67',2.37)+flight(74,17,.32)+flight(84,12,.37);
}
function dad(){
  return lake(107,29,'#366773','#dfbb86','#869299')+fir(23,65,49)+fir(39,61,55,spruce)
    +fir(61,63,33)+fir(130,63,42)+fir(142,66,34)+ledge(79,67,1.22)
    +shelter(77,65,1.19)
    +stroke(pale,'M53 27 54 30 56 26M59 26 61 29M62 26 60 30M70 25 71 28M75 25 76 28M80 24 83 27 84 24',.9)
    +shape(rust,'M34 68V56L42 53 50 57 49 69Z',ink)
    +stroke(hemp,'M38 56 39 68M46 55 46 68M35 60 49 60')
    +stroke(ink,'M102 69 127 39',3)+stroke(wheat,'M102 69 127 39',1.15)
    +shape('#bd532c','M99 74 95 70 106 58 111 62Z',ink)
    +flight(84,14,.51)+flight(98,9,.28);
}
function appleTree(x:number,y:number,s:number){
  return at(x,y,s,
    stroke(dark,'M1 0-2-17-11-24M-1-11 11-25M-2-16 3-28',4)
    +shape('#345237','M-18-17-20-26-14-31-12-36-1-39 8-37 12-33 20-31 22-21 15-14 4-16-4-13Z',ink)
    +repeat(12,i=>dot(14*Math.sin(i*2.4),-25+8*Math.cos(i*5.6),5+i%4,[moss,'#708736','#b0a442'][i%3]))
    +repeat(11,i=>dot(16*Math.sin(i*2.4),-24+8*Math.cos(i*5.6),2.29,i%3?'#b12a1c':'#e64c22')));
}
function clearing(){
  return lake(96,27,'#577f80')+fir(25,65,44)+fir(117,63,49,spruce)
    +shape(pine,'M5 66 26 55 79 51 120 57 150 67 123 71 34 70Z')
    +shape(moss,'M24 67 69 55 99 60 137 68 117 71 65 68Z')
    +shape(wood,'M54 60 54 41 69 25 97 30 103 45V60Z',ink,1.6)
    +stroke(hemp,'M56 46H101M56 51H102M55 56H100',1.34)
    +shape('#a13b22','M48 44 68 23 98 27 109 45 81 44 68 30 53 45Z',ink,2.1)
    +shape(ink,'M89 28V18H95V30ZM61 60V44H71V60Z')
    +shape(wheat,'M79 47H87V54H79ZM91 47H98V54H91Z',ink)
    +stroke(pale,'M92 16C113 14 85 10 105 8',2.4)
    +appleTree(39,65,1.03)+appleTree(119,65,1.17)+appleTree(96,71,.66)
    +stroke(dark,'M16 66 58 69M22 61V71M39 62V72M55 63V72',2.26)
    +stroke(wheat,'M16 65 58 68',1.1);
}
function cairn(){
  const stones=repeat(8,i=>at(78+Math.sin(i*3.5)*4,65-i*6.52,1,
    `<g transform="scale(${1-i*.099} 1)">`+shape(['#81786e','#c1af91','#9e9989','#c9baa6'][i%4],
      'M-29-1-27-6-15-10 19-9 26-5 28 0 15 2-19 2Z',ink,1.52)
      +shape('#565453','M-28-1-24-5-8-2 19-2 23-6 27-1 13 1-20 1Z')
      +stroke(pale,'M-21-6-10-8 16-7',1.44)+'</g>',4*Math.sin(i*6.72)));
  return lake(46,30,'#395f67','#eec280','#818d94')+ledge(78,69,1.22)+stones
    +fir(20,67,32)+fir(133,67,26,spruce)
    +repeat(6,i=>at([109,118,127,114,123,118][i],[68,68,68,61,61,54][i],1,
      shape(dark,'M0 4-14 3-15-4 2-4Z',ink)+dot(0,0,4.04,ink)+dot(0,0,3.14,hemp)+dot(0,0,1.09,dark),9))
    +flight(103,14,.57)+flight(119,19,.34);
}
function wolfSand(){
  const paw=shape(dark,'M-5 2Q0-6 5 2T0 6Q-9 8-5 2Z')+repeat(4,i=>
    at(i*4.1-6.15,i===0||i===3?-2:-5,1,shape(dark,'M-1 2Q-4-1 0-5 4 0 1 2Z'),i*17-25));
  return lake(105,27,'#50838a')+fir(28,59,40)+fir(17,58,28,spruce)+fir(43,56,24,spruce)
    +shape('#b1773e','M3 71 24 57 42 55 84 58 142 56 150 65 125 72 79 70 146 78 98 84 33 86 9 80 21 77Z')
    +shape('#efbd72','M5 74 28 59 53 57 99 63 144 60 117 69 80 69 132 79 72 84 11 80 23 76Z')
    +stroke(pale,'M141 61 119 69 85 70 132 78 109 81M46 83 21 81',1.8)
    +repeat(5,i=>at([39,60,75,89,100][i],[74,76,65,67,61][i],.93-i*.143,paw,49+i*4))
    +cattail(17,77,.63,-12)+cattail(23,78,.42,12)
    +flight(58,22,.56)+flight(67,15,.32)+flight(83,19,.28);
}

const scenes:Record<string,()=>string>={
  silo_twins:gullRock,heron_marsh:troutDam,quarry_face:diggings,dam_crest:dryingRocks,
  otter_rock:otterRock,birch_islet:birchPoint,dads_lean_to:dad,orchard_hill:clearing,
  the_beacon:cairn,wolf_sand:wolfSand,
  blue_burn:burn,pylon_line:strike,truss_bridge:calm,boom_bay:boom,fogbound:fog,
  whistle_rock:whistle,scrapyard_bar:nine,the_boathouse:depot,forge_hearth:forge,radio_tower:kindling,
};
export function hasPrint(id:string) {
  return Object.hasOwn(scenes, id.split(':').at(-1)!);
}
export function redrawPrint(id:string){
  const art=scenes[id.split(':').at(-1)!]();
  return `<svg viewBox="0 0 156 96" aria-hidden="true"><g filter="url(#iw-inkbleed)" stroke-linecap="round" stroke-linejoin="round">${art}</g></svg>`;
}

function burn(){
  const snag=shape(ink,'M-5 1-2-18-4-31-16-45-7-39-9-49-5-39-1-35 0-56 2-50 5-61 3-40 11-48 13-57 14-48 19-50 4-35 2-23 12-30 3-19 4-4 10 2Z')
    +stroke(wood,'M-2-1 1-22 0-31M3-36 12-46');
  return lake(94,30,'#456674','#efb456','#a37b63')+ledge(78,68,1.18,'#71665a')
    +repeat(6,i=>at(29+i*18,60,.59+(i*5%7)*.061,snag,[6,-6,8,-5,9,-2][i]))
    +repeat(8,i=>at(29+i*14,68-3*Math.sin(i*3.7),.82+.14*(i%3),
      shape(pine,'M-12 0-7-3-11-11-4-8-4-18 2-12 12-16 8-8 14-7 9 0Z')
      +shape(moss,'M-1-5-3-17 2-12ZM3-4 14-9 9-4ZM-7-3-10-9-5-6Z')
      +repeat(3,j=>dot(j*4-4,-3-4*(j%2),3.3,ink)+dot(j*4-4,-3-4*(j%2),2.42,'#7098c0')+dot(j*4-5,-4-4*(j%2),.9,pale)),i%2?15:-9));
}
function crown(x:number,y:number,angle=0){
  return at(x,y,1,shape(pine,'M-33-3-24-11-15-10-11-16 2-18 9-12 21-14 31-4 15-3 8 1-8-2-15 1Z',ink)
    +shape(spruce,'M-30-5-23-10-13-9-8-15 2-17 8-11 20-13 27-7 14-9 3-6-7-10-19-5Z')
    +stroke(moss,'M-22-9-15-10M-7-14 1-16 7-12M15-11 21-11',2),angle);
}
function strike(){
  return lake(55,30,'#436775','#d4ba83','#7e8894')+ledge(78,68,1.19)
    +shape(dark,'M65 63 73 53 80 26 76 12 87 18 91 38 106 23 108 26 91 43 89 58 101 65 84 63 75 67Z',ink,2)
    +crown(101,25,13)+shape(wheat,'M81 17 84 35 78 32 82 42 75 57 85 47 86 27Z')
    +shape(wood,'M21 45 35 51 35 33 39 51 68 56 72 62 60 59 66 64 30 57Z',ink,1.8)
    +at(29,48,.65,crown(0,0),-67)
    +stroke(pale,'M37 55 67 60M83 30 83 43 79 51',1.6)
    +stroke(ink,'M88 52 86 58 92 60M51 57 47 63',2)+flight(123,39,.53);
}
function calm(){
  return lake(112,31,'#2d6a71')+ledge(71,65,1.1,'#d3b388')
    +fir(30,61,32)+fir(43,59,42,spruce)
    +shape(wood,'M54 61 62 55 65 36 55 25 68 31 81 16 72 36 70 47 76 61Z',ink,2)
    +crown(64,28,-9)+at(85,32,.72,crown(0,0),12)
    +shape(pale,'M65 39 71 38 70 45 64 46ZM64 49 70 48 70 52 63 53Z')
    +stroke('#9bc5b1','M19 73Q53 80 100 70T148 69M43 84Q91 86 111 76T143 74',3.6)
    +stroke(pale,'M19 72Q58 78 101 69T147 68M45 82Q87 85 106 77T140 73M70 79q22-5 36-3m-11 6 12-2',1.8)
    +flight(113,24,.58)+flight(126,19,.35);
}
function boom(){
  return lake(48,31)+ledge(100,61,.84,hemp)+fir(126,57,37)+fir(112,55,45,spruce)
    +shape(wood,'M74 54 82 33 92 33 101 55Z',ink,2)
    +dot(85,37,12,ink)+dot(85,37,9,rust)+dot(85,37,6,ink)+dot(85,37,2,wheat)
    +stroke(ink,'M85 37 96 24h6M85 42 32 65',2)
    +repeat(4,i=>at(22+6*i,62+6*i,1,
      shape(i%2?wood:'#bd7140','M0-4 86-4Q91 0 86 4H0Z',ink,1.6)
      +stroke(hemp,'M3-2H37M41-2H83',1.4)+dot(0,0,4.6,ink)+dot(0,0,3.35,wheat)+dot(0,0,1.5,dark),-6))
    +repeat(2,j=>repeat(6,i=>at(40+56*j+4*i,57+4.4*i-6*j,1,shape('none','M0 0Q-5-6 0-5L5 0Q7 5 3 3Z',ink,2.5)+stroke(pale,'M0-4 3-1',.88))));
}
function fog(){
  return lake(91,32,'#659199','#cdc6a2','#92a6a0')
    +shape('#c7d2c4','M13 41Q38 35 64 40T145 40L136 52 58 55 16 48Z')
    +repeat(9,i=>fir(21+i*14,63,13+(i*5%19),'#58766b'))
    +shape('#e2e0c9','M7 56Q32 48 64 54T149 51L145 60 71 64 15 61Z')
    +stroke(pale,'M30 42h71M53 57h73M15 60h42M86 46h46',1.75)
    +ledge(68,71,1.03,'#c7bca2')+fir(38,68,53,pine,-9)+fir(21,71,36)+fir(51,65,29,spruce)
    +shape(hemp,'M45 71 62 64 84 63 116 69 100 73 108 75 53 76Z')
    +repeat(15,i=>dot(51+4*i,69+3*Math.sin(i*5),.6+i%3*.37,i%3?dark:pale))
    +cattail(132,72,.92,11)+cattail(124,74,.61,-4)+flight(103,28,.63);
}


function whistle(){
  return lake(107,32)+ledge(76,69,1.27)
    +stroke(ink,'M17 58 55 21 98 59M55 21 32 61',2)
    +shape('#467663','M25 52 55 24 87 50 68 59 38 52 33 45Z',ink,2)
    +shape(pine,'M55 25 68 58 81 51Z')+stroke(hemp,'M28 51 55 24 86 50',2)
    +shape(rust,'M28 45Q87 68 139 38L132 56 122 66Q91 73 46 67L35 57Z',ink,2.25)
    +stroke(wheat,'M33 49Q83 68 136 42',2.3)
    +stroke(dark,'M47 64 77 67 103 66M49 60 68 62',1.68)
    +shape(ink,'M110 58 117 54 121 56 126 53 124 59 119 63 115 61 110 63Z',hemp,1.3)
    +stroke(ink,'M124 58 130 57M113 61 111 65')
    +shape(hemp,'M42 74 48 70 92 62 91 59 107 57 110 60 108 63 92 64 48 72Z',dark)
    +flight(101,21,.61)+flight(117,16,.41);
}
function smoke(x:number,y:number,s:number){
  return at(x,y,s,shape('#68675c','M0 1Q-5-7-14-8C-34-10-27-19-44-19Q-25-22-18-16T-4-11Q8-10 4 2Z')
    +stroke(pale,'M-26-16Q-22-11-14-11T1-5',1.5));
}
function cabin(x:number,y:number,s:number,paint=wood,roof=rust){
  return at(x,y,s,shape(paint,'M-25 0V-23L-11-39 24-24V0Z',ink,1.8)
    +repeat(5,j=>stroke(dark,`M-24 ${j*4-19}h47`,.96))
    +shape(roof,'M-32-21-13-41 13-41 31-20-1-20-13-34-25-21Z',ink,2)
    +stroke(hemp,'M-29-22-13-39 11-39M-6-36 4-24M6-36 15-24',1.7)
    +shape(ink,'M-20-1V-18H-8V-1Z')
    +shape(wheat,'M1-15H17V-6H1Z',ink,2)+stroke(ink,'M9-15V-6M2-11H16',1.35)
    +dot(-11,-9,1,wheat)+stroke(pale,'M-20 0h13',2));
}
function nine(){
  return lake(36,31,'#536d74','#eabe7c')+ledge(77,69,1.24,hemp)
    +fir(29,58,37)+fir(43,61,48,spruce)+fir(132,65,52)
    +cabin(64,52,.75,dark,pine)+cabin(48,64,.91)+smoke(108,20,1)
    +shape(dark,'M101 51 105 18H115L117 51Z',ink,2)+stroke(ink,'M102 19H118',4)
    +cabin(103,66,.97,'#885036','#525a56')
    +repeat(5,i=>at(70+6*i,71,1,shape(wood,'M-3 0V-12H3V0',ink)+dot(0,0,3.8,ink)+dot(0,0,2.8,wheat)+dot(0,0,1.22,dark),-17));
}
function depot(){
  return lake(109,32)+ledge(78,70,1.18,hemp)
    +fir(28,61,40)+fir(41,57,46,spruce)+fir(124,60,26)
    +cabin(58,59,1.13,'#a16337','#326568')
    +stroke(ink,'M47 57 36 78M106 52 97 79',7)
    +stroke(hemp,'M46 57 35 78M105 52 96 79',3.8)
    +shape(wood,'M26 51Q83 59 132 41L122 62 109 68H54Q36 65 26 51Z',ink,2)
    +shape(dark,'M27 50 115 41 132 41Q87 59 27 50Z',ink)
    +repeat(8,i=>stroke(hemp,`M${38+11*i} ${49-i}l6 ${3+Math.sin(i*.43)*4}`,2))
    +stroke(hemp,'M35 56Q79 61 126 48M42 61Q83 67 119 55',1.6)
    +shape(ink,'M70 66 73 57 76 61 80 60 84 67ZM97 56 104 57 101 61 97 60Z')
    +stroke('#375657','M53 66 76 69 108 67',2.55)+gull(123,44,.48);
}
function forge(){
  return lake(115,31,'#536970','#dfac67','#777e78')+ledge(78,70,1.21,hemp)
    +fir(132,63,35)+smoke(61,21,.97)
    +shape('#775145','M30 67V45L47 32 50 19H67L69 34 86 44V67Z',ink,2.15)
    +stroke(dark,'M33 50H85M32 58H85M46 36H72M39 41H78M49 28H68M39 50V57M78 57V63M56 29V34',2)
    +stroke(ink,'M47 20H70M31 45H86',4)
    +shape(ink,'M43 66V58C43 41 73 41 73 58V66Z')
    +shape(rust,'M46 64 48 54 53 59 60 48 62 58 66 53 71 64Z')
    +shape(wheat,'M50 64 55 58 58 63 62 55 67 64Z')
    +shape(wood,'M86 74 89 59 112 59 115 74Z',ink,2)+stroke(dark,'M94 62V73M108 61 107 69',1.6)
    +shape(ink,'M73 40H91V37H126Q122 47 108 48L105 54 114 61H84L93 54 91 49Q79 49 73 40Z',hemp,1.25)
    +stroke(pale,'M76 40H90M93 37H126',1.7)
    +stroke(ink,'M119 74 78 59 74 53M122 67 78 59 71 61',2.55)+dot(81,60,1.55,wheat);
}
function kindling(){
  return lake(48,32,'#396470','#efce91')+ledge(77,71,1.18)+fir(130,63,35)
    +repeat(6,i=>at(107+3*Math.sin(i*5),62-i*6.68,1,
      `<g transform="scale(${1-i*.13} 1)">`+shape(i%2?'#aca390':'#847e71','M-21 0-17-7-7-9 15-8 22-2 18 1Z',ink,1.55)
      +stroke(pale,'M-15-6-6-8 12-7',1.26)+'</g>'))
    +repeat(8,i=>at(33+i*8.18,68+3*Math.sin(i*.46),1,
      shape(i%2?wood:dark,'M-4 0-2-54 3-54 4 0Z',ink,1.5)+stroke(hemp,'M-1-49-2-12',1.4)
      +dot(0,0,4.42,ink)+dot(0,0,3.24,hemp)+dot(0,0,1.24,wood),32-i*9))
    +stroke(hemp,'M57 26 68 29M56 30 69 26M54 32H69',2)
    +repeat(5,i=>at(47+i*7,61,.46,fir(0,0,54,i%2?pine:spruce),-44+i*21))
    +flight(122,19,.51)+flight(132,25,.33);
}

export function redrawIcon(cross:boolean){
  const mark=cross?'M5 2 12 9 19 2 22 5 15 12 22 19 19 22 12 15 5 22 2 19 9 12 2 5Z':'M1 10 21 9.6 23 11 22 14 3 14.5 1 13Z';
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${shape(cross?rust:pine,mark,ink,.68)}</svg>`;
}

