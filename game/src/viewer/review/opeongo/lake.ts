/** Fictional route in chart coordinates. No dependency on a campaign, save or clock. */
export type Point = {x:number; y:number};
export type Season = 'autumn' | 'winter';
export type Shore = Point & {rx:number; ry:number};
export const islands = [
  {x:116,y:462,rx:107,ry:30},
  {x:418,y:275,rx:89,ry:30},
  {x:793,y:126,rx:132,ry:34},
  {x:746,y:444,rx:104,ry:28},
];
export const ice = {x:656,y:290,rx:106,ry:48};
export const birch = {x:471,y:323};
export const marsh = {x:739,y:389};
export const camp = {x:818,y:180};

export function launch(season:Season) {
  return {season, x:204,y:411, angle:-0.32,speed:0, elapsed:0, leg:0, distance:0,
    target:null as Point|null, moving:false, route:season==='autumn' ? [birch,camp] : [marsh,camp]};
}
export type Crossing = ReturnType<typeof launch>;
export const range = (a:Point,b:Point) => Math.hypot(a.x-b.x,a.y-b.y);
export function wind(boat:Crossing) {
  const exposed = boat.x>275 && boat.x<800 && boat.y>202 && boat.y<421
    && !islands.some(i => range(i,boat)<i.rx+8);
  return exposed ? 14 + 10 * Math.sin(boat.elapsed*1.4) : 0;
}
function slide(boat:Crossing,shore:Shore) {
  const x=(boat.x-shore.x)/shore.rx, y=(boat.y-shore.y)/shore.ry;
  const r=Math.hypot(x,y);
  if(r>=1) return;
  boat.x=shore.x+shore.rx*(r ? x/r : 1);
  boat.y=shore.y+shore.ry*(r ? y/r : 0);
}
export function paddle(b:Crossing,dt:number,throttle:number,turn:number) {
  if (!b.route[b.leg]) return;
  if (throttle || turn) b.target=null;
  if (b.target) {
    const angle=Math.atan2(b.target.y-b.y,b.target.x-b.x)-b.angle;
    const error=Math.atan2(Math.sin(angle),Math.cos(angle));
    turn=Math.max(-1,Math.min(1,error*3));
    throttle=Math.max(0,Math.cos(error))*Math.min(1,range(b,b.target)/46);
    if(range(b,b.target)<10) {b.target=null;throttle=0}
  }
  if (throttle) b.moving=true;
  if (b.moving) b.elapsed+=dt;
  b.angle+=turn*dt*3;
  b.speed+=(throttle*82-b.speed)*(1-Math.exp(-dt*3.6));
  const {x,y}=b;
  b.x+=Math.cos(b.angle)*b.speed*dt;
  b.y+=(Math.sin(b.angle)*b.speed+(b.moving ? wind(b) : 0))*dt;
  for(const shore of islands) slide(b,shore);
  if (b.season==='winter') slide(b,ice);
  b.x=Math.max(45,Math.min(955,b.x));
  b.y=Math.max(54,Math.min(498,b.y));
  b.distance+=Math.hypot(b.x-x,b.y-y);
  if(range(b,b.route[b.leg])<33) {
    b.leg++;
    b.speed=0;
    b.moving=false;
    b.target=null;
  }
}
