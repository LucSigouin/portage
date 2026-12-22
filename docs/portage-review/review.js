'use strict';
const get = q=>document.querySelector(q);
const view=get('#view'), pop=get('#picture');
const svg=(d,w=20)=>`<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${d}"/></svg>`;
const right=svg('M4 12h16m-6-6 6 6-6 6',17),left=svg('M20 12H4m6 6-6-6 6-6'),expand=svg('M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',17);
const check=svg('m4 12 5 5L20 6',16), cross=svg('M5 5l14 14M19 5 5 19');
const labels={
  home:'The long canoe',crew:'Four aboard',camp:'First Fire',rough:'Storm crossing',tower:'Tower Landing',carry:'On the carry',starting:'The patched hull',odile:'Odile’s clearing',
  desk:'The trip plan',cast:'Choose a coat',film:'First Light',winter:'First Light · 0:15',inspect:'Inspect the seams',bail:'First bail',sight:'Look across',aboard:'Board the canoe',paddle:'First strokes',return:'Returning player',
  island:'Driftwood at First Fire',builder:'Canoe builder',map:'Bell Dock chart',jar:'Jar 04 · The depot',dialogue:'Meeting Odile',storm:'Storm with HUD',night:'Night crossing',portage:'Portage prompt',tom:'Whistle Rock',plane:'The signal fire',ending:'Ending card',
  inventory:'Inventory',crafting:'Crafting',quests:'Quest log',notebook:'Jar 11 · Windbound',animals:'Wildlife at first light',settings:'Settings',upgraded:'Long canoe with HUD',high:'High · 1440p',medium:'Medium · 1440p',
  'confirm-quota':'Save and quit','quit-quota':'Lobby after write refusal','quit-blocked':'Continue in memory','reload-quota':'Write refused · back to Inspect','reload-ok':'Normal save · Look across','reload-blocked':'Blocked storage · no save',
  'startup-base':'Original menu','startup-trim':'Menu without the lake preload'
};
const natural=['desk','film','inspect','bail','sight','aboard','paddle','return'];
const clean=['home','crew','camp','tower','rough','carry','starting','odile'];
const gallery=['home','inspect','rough','crew','carry','night','desk'];
const img=id=>'frames/'+id+'.jpg';
const source=id=>clean.includes(id)?'Staged · HUD hidden':natural.includes(id)?'New Game · live input':id==='winter'?'Opening film · caption':/^(quit|reload|confirm|startup)-/.test(id)?'Browser comparison':id==='high'||id==='medium'?'Preset comparison · fixed view':'Staged in game';
const dig=n=>String(n).padStart(2,'0');
const jump=(dest,label)=>`<a class="jump" href="#${dest}">${label} ${right}</a>`;
const heading=(title,info='')=>`<div class="sectionHead"><h2>${title}</h2>${info}</div>`;
const intro=(section,title,blurb)=>`<div class="intro"><div><div class="kicker">${section}</div><h1>${title}</h1></div><p>${blurb}</p></div>`;
const photo=(id,cap=labels[id],defer=true)=>`<button class="photo" data-img="${id}" aria-label="Enlarge ${labels[id]}"><span><img ${defer?'loading="lazy"':''} src="${img(id)}" alt="${labels[id]}"><i>${expand}</i></span>${cap?`<small>${cap}</small>`:''}</button>`;
const rowPics=ids=>`<div class="pictures" style="--cols:${ids.length}">${ids.map(id=>photo(id)).join('')}</div>`;
const tabs=(options,selected,key)=>`<div class="modes">${Object.entries(options).map(([id,label])=>`<button data-${key}="${id}" aria-pressed="${id===selected}">${label}</button>`).join('')}</div>`;
let current=0, galleryIds=[], galleryIndex=0;
get('[data-turn="-1"]').innerHTML=left;
get('[data-turn="1"]').innerHTML=right;
get('[data-close]').innerHTML=cross;
function displayPic(id){
 galleryIndex=galleryIds.indexOf(id);
 get('.canvas img').src=img(id);
 get('.canvas img').alt=labels[id];
 get('.lightHead b').textContent=labels[id];
 get('.lightFoot span').textContent=dig(galleryIndex+1)+' / '+dig(galleryIds.length)+'     ·     '+source(id);
 pop.querySelectorAll('[data-turn]').forEach(b=>b.hidden=galleryIds.length<2);
 if(!pop.open)pop.showModal();
}
function stepPic(by){displayPic(galleryIds[(galleryIndex+by+galleryIds.length)%galleryIds.length])}
pop.addEventListener('click',e=>{if(e.target===pop||e.target.closest('[data-close]'))pop.close(); const btn=e.target.closest('[data-turn]');if(btn)stepPic(+btn.dataset.turn)});
window.addEventListener('keydown',e=>{if(pop.open&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();stepPic(e.key==='ArrowRight'?1:-1)}});
function openPic(id){
 galleryIds=Array.from(new Set([...view.querySelectorAll('[data-img]')].filter(b=>b.getClientRects().length).map(b=>b.dataset.img)));
 if(get('.hero')&&gallery.includes(id))galleryIds=gallery;
 if(!galleryIds.includes(id))galleryIds.unshift(id);
 displayPic(id);
}
const issues=[
 {level:'High',area:'Saves',name:'Save and quit exits after a failed write',short:'Save and quit can lose progress',risk:'The session closes even when the browser rejects the save.',how:'Bail to 0%, reject the next save with QuotaExceededError, then Save and quit. Continue reopens the 30% full canoe. With storage available it stays empty.',fix:'Check saveNow() before closing. Keep the session open and offer Retry or Quit without saving.',ref:'client/session.ts 454–461, 512–529 · client/viewmodels/menus.ts 248',pics:['confirm-quota','reload-quota','reload-ok']},
 {level:'High',area:'Saves',name:'Blocked storage offers a temporary Continue',short:'Temporary saves vanish on reload',risk:'The menu looks saved until the tab reloads.',how:'Deny localStorage reads before boot. Start, bail and quit. Continue appears in the lobby. Reload and the game says “No saved game yet.”',fix:'Label this session temporary before New Game. Keep the warning on the pause menu and offer a save export.',ref:'main.ts 45–62, 120 · browserStorage()',pics:['quit-blocked','reload-blocked']},
 {level:'High',area:'Story',name:'Dad dies in the film and returns at the Cairn',short:'The opening contradicts the ending',risk:'At 0:15 the brother says “He died last winter.” The ending promises a trip for all three next year.',how:'Compare First Light with Tom’s dialogue, objective four of Bring him home and the ending card. No scene explains the reversal.',fix:'Keep the reunion. Record “Last winter he asked us to take the next one.” Update the next line, captions and both movie formats.',ref:'interface/first-light/first-light.en.vtt 23 · data/dialogue.ts 247, 284 · client/viewmodels/menus.ts 213–218',pics:['winter','ending']},
 {level:'Medium',area:'Ending',name:'Reload after the flyover skips the credits',short:'A ten-second gap can hide the ending',risk:'The save remembers the plane passed. The countdown to the card lives only in memory.',how:'Save the staged finale 45, 50 or 53 seconds after ignition. Load in a new session. No credits by 59 s in all three trials. A 42 s reload and uninterrupted play both opened credits at 54 s.',fix:'On load, restore the pending card from beaconLitAt and plane_passed. Save a dismissed flag so free play stays clear.',ref:'sim/lastact.ts 31–38 · client/session.ts 225, 407–431, 608–618',pics:['plane','ending']},
 {level:'Low',area:'Art',name:'Continue shows the wrong coat',short:'Trapper becomes Voyageur in the lobby',risk:'A Trapper save previews a different character beside the correct canoe.',how:'Pick Trapper and return to the saved lobby. The preview always sets the character to Voyageur. The saved pick is intact.',fix:'Read the local player’s character with the canoe preview. Include it in the scene refresh key.',ref:'look/kettle-lake.ts 98–109 · client/preview.ts',pics:['inspect','return']},
 {level:'Low',area:'Story',name:'Jar 19 moves Tom’s return date',short:'The trip plan and the tower disagree',risk:'He left August 20 and promised August 25. On Day 6 he still says he is due tomorrow.',how:'Compare First Light at 0:36–0:41 with Day 6 at Tower Landing. Counting departure as Day 1 puts that night on August 25.',fix:'Write “I was due home today.” Let that missed deadline carry the urgency.',ref:'data/bottles.ts 92 · interface/first-light/first-light.en.vtt 44–49',pics:['desk','tower']},
 {level:'Low',area:'Docs',name:'The public description still sells a flood',short:'An older pitch survives in the README',risk:'The README promises 15 islands and a Beacon. The current journey has 25 named landings and a family rescue.',how:'The brief also describes code-only assets, three survivors and a relay still to come. The current build includes video and voice, five NPCs and a working relay path.',fix:'Replace the short pitch and screenshots. Separate historical decisions from current rules and the relay setup.',ref:'README.md · BRIEF.md · data/world.ts · data/dialogue.ts',pics:['desk','tom']}
];
get('#count').textContent=issues.length;
const hardware='Apple M5 · Chromium 153 · Metal';
const runs=['1080p','1440p','4K'];
const qa={pass:34,failed:5,entries:201,detail:'Five browser checks failed under heavy load. Their causes remain open.'};
const pending=[
 ['Co-op','Guest saw 0.008 m of a 7.18 m paddle. The rerun stalled earlier at the join notice.','relay.spec.ts 233, 249'],
 ['Camp','The smoker build click exceeded 6.5 s.','shore-camp.spec.ts 100'],
 ['Gathering','The 30 s test expired while waiting for the boulder prompt.','shore-camp.spec.ts 234'],
 ['Narration','Tom’s playback clock stayed at zero for 5 s. The short landscape test passed.','trip-reading.spec.ts 54'],
 ['Canoe hint','The 60 s test expired on F before it could check the layout.','workbench-hint.spec.ts 33']
];
const sizes=[51.0,39.1,31.5];
function meter(i){
 return `<div class="meter"><b>${runs[i]}</b><span><i style="width:${sizes[i]*100/60}%"></i></span><strong>${sizes[i].toFixed(1)} <small>fps</small></strong></div>`
}
function hero(){
 return `<div class="hero"><div class="stage">${photo(gallery[current],'',false)}<div class="caption"><b>${labels[gallery[current]]}</b> <small>${dig(current+1)} / ${dig(gallery.length)}</small></div></div>
 <div class="filmstrip" aria-label="Game captures">${gallery.map((id,i)=>`<button data-scene="${i}" aria-pressed="${current===i}" aria-label="Show ${labels[id]}"><img src="${img(id)}" alt=""></button>`).join('')}</div></div>`
}
function home(){
 return `<section class="overview">${hero()}
 <div class="verdict"><div class="kicker flag">Review verdict</div>
 <h1>Fix saving first.</h1>
 <p>The canoe makes progress visible, from the first patch to the full sail. Two save failures put that progress at risk.</p>
 <div class="topIssues">${issues.slice(0,3).map((issue,i)=>`<a href="#issues/${i}"><span class="number">${dig(i+1)}</span><b>${issue.short}</b>${right}</a>`).join('')}</div>
 <div class="pair">${jump('issues','All '+issues.length+' issues')}${jump('design','Design notes')}</div></div></section>
 <section class="overview lower">
 <div>${heading('On the water',jump('performance','Performance'))}
 <div class="splitStats"><div>${[0,1,2].map(meter).join('')}<p class="sub">High · 20 s paddle · 60 fps target · M5</p></div>
 <div class="gain"><b>+10.8%</b><strong>1440p frame rate</strong><small>High → Medium · fixed view</small></div></div></div>
 <div>${heading('Test results',jump('tests','Evidence'))}
 <div class="results">${[['Game', '4,094'],['Relay','92'],['Audio','131'],['Browser',qa.pass+'/'+(qa.pass+qa.failed)]].map(([name,value])=>`<div><b>${value}</b><span>${name==='Browser'?'<span class="warning">!</span>':check} ${name}</span></div>`).join('')}</div>
 <p class="sub">${qa.failed?qa.failed+' browser failures · ':''}6 of 6 standard runs finished without a wipeout.</p>
 </div></section>`
}
function issueList(index){
 return intro('Issue log','What can go wrong','Three high priorities. Select a row for the reproduction, fix and source location.')+
 `<section class="issueList">${issues.map((item,i)=>`<details name="bug" id="bug-${i}" ${i===index?'open':''}>
 <summary><span class="number">${dig(i+1)}</span><span class="severity ${item.level}">${item.level}</span><b>${item.name}</b><span class="area">${item.area}</span><i class="plus"></i></summary>
 <div class="bugDetail"><div><p>${item.risk}</p><p>${item.how}</p><p class="action"><strong>Fix</strong> ${item.fix}</p><small class="code">${item.ref}</small></div>${rowPics(item.pics)}</div></details>`).join('')}</section>`
}

function comparison(a,b,tagA,tagB){
 return `<div class="compare" style="--cut:50%"><img src="${a}" alt="${tagA}"><img class="over" src="${b}" alt="${tagB}"><em>${tagA}</em><em>${tagB}</em><span><i>↔</i></span><input type="range" min="0" max="100" value="50" aria-label="Compare ${tagA} on the left and ${tagB} on the right"></div>`
}
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const detail=(title,body,open=false)=>`<details class="fold" ${open?'open':''}><summary>${title}<i class="plus"></i></summary><div>${body}</div></details>`;
function chart(v){
 const pts=v.map((n,i)=>[i*18+3,46-n*.69].join(',')).join(' ');
 return `<svg role="img" aria-label="Two-second fps samples, ${v.join(', ')}" class="trace" viewBox="0 0 168 48"><path d="M2 4.6h164" stroke="#a09b88" stroke-dasharray="3 3"/><polygon fill="#cfdfd8" points="3,46 ${pts} 165,46"/><polyline fill="none" stroke="#236761" stroke-width="2.1" points="${pts}"/></svg>`;
}
function performancePage(){
 const rows=lake.perf.map((p,i)=>[runs[i],chart(p.framesPerSecond),sizes[i].toFixed(1),p.frameTimes.p95.toFixed(1)+' ms',p.frameTimes.p99.toFixed(1)+' ms',Math.round(p.frameTimes.worst)+' ms',p.rungs.at(-1)+'/11']);
 return intro('Performance','High missed 60 fps',hardware+' · Local build. Background activity varied, so use these as spot checks.')+
 `<section class="two perf"><div>${heading('Same view, different presets')}${comparison(img('high'),img('medium'),'High','Medium')}<div class="pair"><small>Drag to compare the ink and reflections</small>${jump('assets/quality','Full frames')}</div></div>
 <div>${heading('Measured changes')}
 <div class="delta"><div><b>+10.8%</b><strong>45.6 → 50.6 fps</strong><p>1440p High to Medium. The canoe stays sharp at 1:1. Try Medium first on a busy Mac.</p></div>
 <div><b>−1.24 MB</b><strong>Menu image</strong><p>Drop the unused Kettle Lake preload. Both test menus opened. The main film loads separately.</p></div>
 <div><b>−11.41 MB</b><strong>Build only</strong><p>Exclude the old lake video pair. The lobby now draws live. Neither video loaded on first visit.</p></div></div></div></section>
 <section class="block">${heading('Moving canoe','<small>20 s per size · 60 fps cap · 2 s samples</small>')}
 ${table(['Window','FPS over time','Avg fps','95th','99th','Worst','Final rung'],rows)}
 <p class="sub">High with automatic quality. At 4K the world reached half resolution and simplified trees. The last two seconds hit 58 fps. Profile the 1.07 s stall before changing the quality limits.</p></section>
 ${detail('What the settings cost',table(['Output','High','Low preset','Minimum rung','60 fps budget'],lake.perf.map((p,i)=>[runs[i],...[0,2,1].map(j=>p.costs[j].toFixed(1)+' ms'),'16.7 ms']))+'<p>Built-in fixed-view batch test, including GPU completion. Low draws the world at 75% per axis. The bottom rung uses 50% and removes distant forest detail. These times are separate from the moving run.</p>')}
 ${detail('Where to profile next',table(['High · 1080p','Draw calls','Triangles'],[['Patched canoe','358','1.16 M'],['Long canoe','502','1.75 M'],['Same hull · four aboard','772','1.89 M'],['First Fire','299','2.06 M'],['Tower Landing','386','2.07 M']])+'<p>Three extra passengers add 270 calls in the long-canoe view. Investigate batching repeated clothing and gear before cutting character detail. These are all-pass counts from held scenes, measured outside the timing runs.</p>')}
 ${detail('Test conditions and transfer sizes',`<p><b>Preset test.</b> Three 4.25 s windows each, same frozen lake, full 2560 × 1440, automatic changes locked. Engine frame counts. High 45.6 / 46.1 / 45.2. Medium 50.6 / 50.3 / 50.8. Reported gain uses medians. No image capture while timing.</p>
 <p><b>Motion test.</b> The built-in ?perf=1 follows a curved paddle route. One run per resolution. The 95th percentile is the frame time that 95% of samples met or beat. Rung 0 retains everything. Rung 11 makes the largest cuts.</p>
 <p><b>Load experiment.</b> Fresh contexts, first menu, no film. Browser resource bodies excluding HTML totalled 4.28 MB versus 3.08 MB. Removing the poster request saved 1,238,024 image bytes. The modified loader was served uncompressed. No load-time gain inferred.</p>${rowPics(['startup-base','startup-trim'])}
 <p><b>Disk.</b> The local build totalled 95.47 MB, including 50.12 MB of First Light and 23.71 MB of alternate coat clips across both codecs. Removing kettle.mp4 and kettle.webm would leave 84.06 MB. Keep the film fallbacks.</p><small class="code">public/loading/first-light.js 67–70 · look/quality.ts · client/perf/readout.ts · checks/</small>`)}`
}
const critiques=[
 ['aboard','Controls','The first crossing','One R press empties the canoe in three scoops. F then looks across and boards.','Change the last prompt to “Board and paddle · W” so movement follows naturally.'],
 ['island','Gathering','An edge first','The first knife takes one stick, two fibers and two stones. The quest asks for three sticks and four fibers.','Show knife cost and reserve supplies on separate lines. The knife is possible before the counters fill.'],
 ['camp','Crafting','Portable camp','Packing a bench makes the next landing a choice. First Fire already has a bench and a fire.','Name the permanent stations before suggesting a second set. Save the build prompt for departure.'],
 ['carry','World','The title action is optional','The standard bot finishes without a carry. Dad’s five spots and envelope add ten carries.','Offer a short optional carry at Pointer Landing with a visible reward across the trail.'],
 ['builder','Progression','The radio takes the longest','On seed 3 the sail takes 12 seconds after the bell. The radio takes another 23.4 minutes.','Give Tink a short intercepted signal after the first salvaged part. Keep the tuning dial for the payoff.'],
 ['quests','Interface','The notebook has competition','Quest log, notebook, map and builder all carry clues. The log groups 15 unknown quests under eight hints.','Collapse unknown quests behind a count. Put the nearest usable clue beside the current objective.'],
 ['crew','Co-op','A shared canoe reads well','Four coats are easy to track. The common tool belt avoids duplicate work.','Test a real remote crew steering and voting during a storm. Four idle seats only test the picture.'],
 ['night','Readability','Night keeps the boat visible','The lantern, pale wake and hull stand out. Thin dark marks get lost along the shoreline.','Give the active landing a stronger outline at night. Keep the rest of the shore dark.'],
 ['dialogue','Characters','Let Odile share the frame','Odile’s story about Tom fixing her chair says more than another task. The player can stand directly in front of her.','Offset the camera during the first exchange so both faces stay in view.'],
 ['map','Access','The map backs up the radio','The chart marks the source of the three clicks. The film has captions and the game offers reduced motion and patterned meters.','Pair the dusk signal with three quiet visual ticks. Check keyboard focus and small text at high UI scale.'],
 ['rough','Sound','Give the storm a listening pass','The bell keeps time. The radio gets louder near Whistle Rock. All 131 offline audio checks passed.','Listen for Tom’s clicks under wind and rain. The output meter cannot judge whether a player hears the clue.'],
 ['tower','Survival','The weather matters','Two of six careless runs had one wipeout each. All six finished. Both hunger and thirst affect exertion.','Keep the recovery rules. Watch a first-time player read slate skies before raising the cost of a storm.']
];
const beats=[.5,.8,1.7,12,15.6,26.5,29.2,30.7,30.9,54.3,62.8,84];
function design(){
 const pace=beats.map((t,i)=>{let mins=t-(beats[i-1]||0);return `<div class="paceRow"><small>${dig(i+1)}</small><span>${lake.quests[i].name}</span><i><b style="width:${mins/23.4*100}%"></b></i><b>${mins.toFixed(1)} min</b></div>`}).join('');
 return intro('Design notes','Let the boat tell the story','The clearest progress bar is the rig itself. The next improvement is giving the player a reason to carry it sooner.')+
 detail('Quest pacing · 84 minutes on seed 3',`<div class="pace">${pace}</div><p>Minutes per quest from rounded checkpoint times. Three clicks and Bring him home account for 44.6 of 84 minutes. This bot knows the route. Human pacing remains unmeasured.</p>`)+
 `<section class="cards">${critiques.map(([id,area,title,good,change])=>`<article>${photo(id,'')}<div class="kicker">${area}</div><h3>${title}</h3><p>${good}</p><p class="action">${change}</p></article>`).join('')}</section>`
}
function noteRead(index){
 let n=lake.notes[index];return `<div class="noteText"><div class="kicker">Jar ${dig(index+1)} of 27 · ${n.place}</div><h3>${n.name}</h3>${n.text.split('\n\n').map(t=>'<p>'+t+'</p>').join('')}</div>`;
}
function story(){
 return intro('Story · Spoilers','Keep the reunion','Dad’s request to bring the other brother next time gives the rescue its best line. Make the opening match the family at the finish.')+
 `<div class="two story">${photo('winter','First Light · 0:15  /  “He died last winter.”',false)}${photo('ending','Ending  /  “Next year, all three of you go together.”',false)}</div>
 <div class="storyNotes">
 <div><div class="kicker">Change · Opening</div><h3>Give Dad a reason to wait</h3><p>Suggested pickup for the brother’s voice and captions</p><blockquote>“Last winter Dad asked us to take the next one. Just Tom and me. We had words. I backed out.”</blockquote></div>
 <div><div class="kicker">Keep · Jars 14 and 15</div><h3>Tom teaches by failing</h3><p>“If there is a second jar past this one, it worked.” The next jar opens with “It did not work.” That joke makes the second float feel necessary.</p>${jump('story/14','Read the two jars')}</div>
 <div><div class="kicker">Change · Timeline</div><h3>Make Day 6 hurt</h3><p>August 20 departure. August 25 due. August 27 search. At the tower, switch “I am due home tomorrow” to “I was due home today.”</p>${jump('story/19','Read jar 19')}</div></div>
 ${detail('Tom’s 27 jars · read the originals',`<div class="reader"><div class="noteList">${lake.notes.map((n,i)=>`<button data-note="${i}">${dig(i+1)} &nbsp; ${n.name}</button>`).join('')}</div><div><div id="note"></div><div class="pair"><button class="jump" data-note-dir="-1">${left} Previous</button><button class="jump" data-note-dir="1">Next ${right}</button></div></div></div>`)}
 ${detail('Quest line · 12 main and 15 side quests',lake.quests.map((q,i)=>`<div class="quest"><span>${i<12?'Main':'Side'} ${dig(i<12?i+1:i-11)}</span><b>${q.name}</b><div>${q.steps.join('  ·  ')}</div></div>`).join(''))}
 <div class="listen"><div><h3>Tom’s trip plan</h3><small>Original desk recording · voice playback only</small></div><audio controls preload="none" src="art/tom.mp3"></audio></div>`
}

const groups={
 'Lake':['home','starting','rough','crew','night','carry','tower','camp','island','odile','animals','tom','plane','upgraded','storm','portage'],
 'Opening':['desk','cast','film','winter','inspect','bail','sight','aboard','paddle','return'],
 'Interface':['builder','quests','inventory','crafting','map','dialogue','jar','notebook','settings','ending','patch','radio','scope','winch'],
 'Comparisons':['high','medium','startup-base','startup-trim','confirm-quota','quit-quota','reload-ok','reload-quota','quit-blocked','reload-blocked']
};
const testFrames={patch:'Patch the seams',radio:'Radio tuning',scope:'Sighting table',winch:'Winch ratchet'};
Object.assign(labels,testFrames);
let activeGear='mast_sail', activeItem=0,activeNote=0;
const galleryPage=group=>`<div class="pair galleryHead">${tabs({Lake:'Lake',Opening:'Opening',Interface:'Interface',Comparisons:'Comparisons'},group,'group')}<small>${groups[group].length} captures · select to enlarge</small></div><div class="imageGrid">${groups[group].map(id=>photo(id)).join('')}</div>`;
const gearFile=g=>'art/'+(g.tier===undefined?g.id:'hull-'+g.tier)+'.webp';
function part(){
 let g=lake.gear.find(row=>row.id===activeGear);
 let mounted=g.tier===undefined;
 let top=mounted?'Attachment · needs hull '+g.min:'Hull tier '+g.tier+' / 3';
 return `<div class="product"><div class="productArt">${mounted?comparison('art/fit-'+g.id+'-bare.webp','art/fit-'+g.id+'-on.webp','Before','Fitted'):`<img src="${gearFile(g)}" alt="${g.name}">`}</div>
 <div><div class="kicker">${top}</div><h2>${g.name}</h2><p>${g.description}</p>
 <small>${g.cost||'Starting boat'}</small>
 ${g.tools.length?`<small>Tools · ${g.tools.join(', ')}</small>`:''}
 ${g.needs?.length?`<small>Requires ${g.needs.join(', ')}</small>`:''}
 </div></div>`
}
const parts=()=>`<div id="part">${part()}</div><div class="pickGrid">${lake.gear.map(g=>`<button data-gear="${g.id}" aria-pressed="${activeGear===g.id}"><img alt="" src="${gearFile(g)}">${g.name}</button>`).join('')}</div>
 <div class="campArt">${['fire','bench','smoker','forge'].map((id,i)=>`<div><img alt="" src="art/camp-${id}.webp"><span>${['Campfire','Workbench','Smoker','Forge'][i]}</span></div>`).join('')}</div>`;
function itemView(){
 let it=lake.items[activeItem];return `<div class="itemInfo">${it.svg}<div><div class="kicker">${it.category}</div><h3>${it.name}</h3></div><p>${it.description}</p></div>`
}
const items=()=>`<div id="item">${itemView()}</div><div class="pickGrid inventory">${lake.items.map((it,i)=>`<button data-item="${i}" aria-pressed="${i===activeItem}">${it.svg}${it.name}</button>`).join('')}</div>`;
function assets(sub){
 let mode=({quality:'scenes',items:'items',scenes:'scenes'})[sub]||'boat';
 return intro('Asset review','Built around the canoe','The sail and floats read clearly at a distance. On deck, the map table and chests need the builder’s close-up. Select a fitting and drag the divider.')+
 tabs({boat:'4 hulls + 19 fittings',items:'58 inventory icons',scenes:'Game captures'},mode,'asset')+
 `<section id="collection">${mode==='boat'?parts():mode==='items'?items():galleryPage(sub==='quality'?'Comparisons':'Lake')}</section>`
}
function tests(){
 const rows=[['3',84,137.7,116.1,1],['1',86.2,177.9,79.6,0],['2',78.9,136.6,111.9,0],['7',84.1,167.3,130.9,0],['20',84.7,143.7,90.7,1],['33',73.3,166.2,94.4,0]];
 return intro('Evidence','What was tested','Local source and a fresh production bundle on 17 December. No deployment. The later scenes use in-game staging.')+
 `<div class="two checks"><div>${heading('Automated checks')}
 ${table(['Suite','Passed','Scope'],[
 ['Game','4,094 / 4,094','271 files · typecheck passed'],
 ['Relay','92 / 92','Local Worker · 23 suites'],
 ['Browser',qa.pass+' / '+(qa.pass+qa.failed),'Selected Playwright journeys'],
 ['Audio','131 / 131','Offline renders · peak −0.6 dBFS'],
 ['Artwork',qa.entries+' entries','Asset viewer render sweep']
 ])}<p class="sub">${qa.detail}</p></div>
 <div>${heading('Hands on the controls')}${rowPics(['bail','paddle'])}
 <p>New Game → Trapper → skip film → F, R, F, F, W. The canoe went from 30% full to dry, then travelled 14.2 m. Pausing and reloading reached the saved lobby.</p></div></div>
 ${detail('Five browser failures to retest',`<div class="pending">${table(['Check','Observed under load','File in e2e/tests'],pending)}</div><p>Repeat on an idle machine. Check the host and guest positions first, then confirm that Tom’s reading starts on click.</p>`)}
 ${detail('Save checks · two failures and a working control',table(['Browser storage','After quit','After reload'],[['Available','Continue','Look across · 0% water'],['Write refused','Continue','Inspect · 30% water'],['Reads blocked','Continue','No saved game']])+rowPics(['reload-ok','reload-quota','reload-blocked']))}
 ${detail('Bot journeys · minutes of play',table(['Seed','Main','With Dad’s six quests','Careless','Careless wipeouts'],rows)+'<p>Every journey finished. No wipeouts on the main or extended routes. The simulation bot bypasses film and human reading time. It does not validate the ending card.</p>')}
 ${detail('Build and coverage',`<p>Local desktop build, revision 5292a0c with working changes, Three.js 187, save format 10 and network protocol 20. The solo bundle has no relay. The dev server connects to a local Worker.</p><p>25 named landings, 232 fixed nodes, 22 recipes, 8 tools, 4 playable characters, 5 NPCs, 27 jars and 27 quests. Counts come from game tables. Individual asset quality was sampled visually.</p><p>Browser runs cover entry, film fallback, camp, crafting, upgrades, paint, instruments, quests, co-op and the finale. Some use staged supplies or progression. No public servers, physical display latency, long memory soak, human listening session or remote playtest were assessed.</p><small class="code">checks/ holds the benchmarks, browser results and replay scripts.</small>`)}
 ${detail('Release checks to add',`<ol><li>Block storage and fail writes separately. Make both warnings survive a trip back to the menu.</li><li>Reload at seconds 42, 45, 50 and 53 of the flyover. Require one ending card per journey.</li><li>Run a four-player storm on separate machines. Measure how late the guest sees the host move.</li><li>Time a new player from the first jar to a repaired hull. Watch for duplicate camp builds.</li></ol>`)}`
}
function setNote(i){
 activeNote=(i+lake.notes.length)%lake.notes.length;
 get('#note').innerHTML=noteRead(activeNote);
 document.querySelectorAll('[data-note]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.note)===activeNote));
 const active=get('[data-note][aria-pressed=true]');
 const list=active.parentElement;
 list.scrollTop+=active.getBoundingClientRect().top-list.getBoundingClientRect().top-57;
}
function render(){
 const [page,arg]=location.hash.slice(1).split('/');
 const pages={overview:home,issues:()=>issueList(arg===undefined?0:+arg),performance:performancePage,story,design,assets:()=>assets(arg),tests};
 const section=Object.hasOwn(pages,page)?page:'overview';
 document.querySelectorAll('nav a').forEach(a=>{if(a.hash==='#'+section)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 if(pop.open)pop.close();
 view.innerHTML=pages[section]();
 window.scrollTo(0,0);
 if(section==='story'){
  const reader=get('.reader').closest('details');
  if(arg){reader.open=true;reader.scrollIntoView({block:'center'})}
  setNote(arg?Number(arg)-1:activeNote);
  reader.addEventListener('toggle',()=>{if(reader.open)setNote(activeNote)});
 }
 if(section==='issues')document.querySelectorAll('.issueList details').forEach((d,i)=>d.addEventListener('toggle',()=>{if(d.open)history.replaceState(null,'','#issues/'+i)}));
 if(arg==='quality'&&section==='assets')get('#collection').scrollIntoView({block:'start'});
}
view.addEventListener('input',e=>{if(e.target.matches('.compare input'))e.target.parentElement.style.setProperty('--cut',e.target.value+'%')});
view.addEventListener('click',e=>{
 let button=e.target.closest('button');if(!button)return;
 const a=button.dataset;
 if(a.img)return openPic(a.img);
 if(a.scene!==undefined){
  current=+a.scene;
  get('.hero').outerHTML=hero();get('[data-scene="'+current+'"]').focus({preventScroll:true});
 }
 if(a.asset){location.hash='assets/'+a.asset}
 if(a.group){get('#collection').innerHTML=galleryPage(a.group);get('[data-group="'+a.group+'"]').focus({preventScroll:true})}
 if(a.gear){
  activeGear=a.gear;get('#part').innerHTML=part();
  document.querySelectorAll('[data-gear]').forEach(b=>b.setAttribute('aria-pressed',b===button));
  if(get('#part').getBoundingClientRect().top<0)get('#part').scrollIntoView({block:'start'});
 }
 if(a.item!==undefined){
  activeItem=Number(a.item);get('#item').innerHTML=itemView();
  document.querySelectorAll('[data-item]').forEach(b=>b.setAttribute('aria-pressed',b===button));
 }
 if(a.note!==undefined)setNote(Number(a.note));
 if(a.noteDir)setNote(activeNote+Number(a.noteDir));
});
window.addEventListener('hashchange',render);render();
