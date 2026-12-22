import { Stage } from '../stage.ts';
import { entryById } from '../catalogue.ts';
import { rasterizeIcon } from '../icon-save.ts';
import { groups } from './assets.ts';
import type { Asset } from './assets.ts';
import { initialView } from './models.ts';
import type { Model } from './models.ts';
import { audition } from './sounds.ts';
import { get, el, button, picture } from './ui.ts';

const host = get('stage'), tools = get('tools'), options = get('options'), actions = get('actions');
const status = get('status'), stats = get('stats');
let renderer: Stage | undefined;
function download(blob: Blob | null, name: string) {
  if (!blob) { status.textContent = 'Could not save this preview.'; return; }
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = name.replaceAll('/', '-') + '.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

function viewModel(model: Model) {
  const stage = renderer ??= new Stage();
  const values = Object.fromEntries(model.controls.map(c => [c.key, c.default]));
  let subject = model.build(values);
  stage.setSubject(subject);
  host.replaceChildren(stage.canvas);
  let view = initialView(model.id, subject, 1);
  let zoom = 1;
  const draw = () => stage.draw({ view, light: 'day', grid: false, background: 'paper' });
  function resize() {
    stage.resize(host.clientWidth, host.clientHeight, window.devicePixelRatio);
    view.distance = initialView(model.id, subject, stage.aspect).distance / zoom;
    draw();
  }
  function reset() {
    view = initialView(model.id, subject, stage.aspect);
    zoom = 1;
    resize();
  }
  function magnify(factor: number) {
    zoom = Math.max(.4, Math.min(6, zoom * factor));
    view.distance = initialView(model.id, subject, stage.aspect).distance / zoom;
    draw();
  }
  const canvas = stage.canvas;
  canvas.onpointerdown = e => canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove = e => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    view.yaw -= e.movementX * .45;
    view.pitch = Math.max(-75, Math.min(89, view.pitch + e.movementY * .35));
    draw();
  };
  canvas.onwheel = e => { e.preventDefault(); magnify(Math.exp(-e.deltaY * .002)); };
  const turn = (step: number) => { view.yaw += step; draw(); };
  tools.append(button('left', 'Turn left', () => turn(-30)), el('span', '', 'Drag to rotate'),
    button('right', 'Turn right', () => turn(30)), button('minus', 'Zoom out', () => magnify(.8)),
    button('plus', 'Zoom in', () => magnify(1.25)), button('reset', 'Reset view', reset));
  const observe = new ResizeObserver(resize);
  observe.observe(host);
  const labels = model.controls.map(c => {
    const label = el('label', '', c.label);
    const select = el('select');
    for (const choice of c.choices) select.add(new Option(choice.label, choice.value));
    select.value = values[c.key];
    select.onchange = () => {
      values[c.key] = select.value;
      stage.setSubject(null);
      subject.dispose();
      try {
        subject = model.build(values);
        stage.setSubject(subject);
        describe();
        reset();
        status.textContent = '';
      } catch { status.textContent = 'This variant could not load. Choose another option.'; }
    };
    label.append(select);
    options.append(label);
    return label;
  });
  function describe() {
    labels.forEach((label, i) => {
      const { when, key } = model.controls[i];
      label.hidden = when ? values[when.key] !== when.is : key === 'hull' && ['stand','walk','sleep','carry'].includes(values.pose);
    });
    stats.textContent = subject.triangles.toLocaleString('en-CA') + ' triangles · ' + subject.drawCalls + (subject.drawCalls === 1 ? ' draw call' : ' draw calls');
  }
  describe();
  const png = button('download', 'Save PNG', () => {
    stage.capture({ view, light: 'day', background: 'checker', grid: false }).toBlob(blob => download(blob, model.id));
    draw();
  }, 'primary');
  png.append('Save PNG');
  actions.prepend(png);
  return () => {
    observe.disconnect();
    canvas.onpointerdown = canvas.onpointermove = canvas.onwheel = null;
    stage.setSubject(null);
    subject.dispose();
  };
}

export function inspect(a: Asset): () => void {
  host.replaceChildren();
  tools.replaceChildren();
  options.replaceChildren();
  actions.replaceChildren();
  status.textContent = stats.textContent = '';
  get('source').textContent = a.source;
  get('title').textContent = a.name;
  get('category').textContent = groups[a.group] + ' · ' + a.kind;
  const stationNote = a.id === 'camp/forge' ? 'The portable forge replaces the canoe forge and its separate bellows icon.'
    : a.id === 'camp/bench' || a.id === 'camp/smoker' ? 'This station now belongs to Shore Camp. Build it on land and pack it for the next island.' : '';
  get('description').textContent = a.description || stationNote;
  get('info').scrollTop = get('detail').scrollTop = 0;
  get('info').querySelector('details')!.open = false;
  get('guide').replaceChildren();
  const workshop = entryById(a.id);
  if (workshop) {
    const link = el('a', 'workshop', 'Open in workshop');
    link.href = (import.meta.env.VITE_PORTAGE_GAME === undefined ? './viewer.html' : './') + '?thing=' + encodeURIComponent(a.id);
    actions.append(link);
    for (const group of workshop.guide?.() ?? []) {
      const section = el('details');
      section.append(el('summary', '', group.title));
      if (!group.lines.length) section.append(el('p', '', group.empty));
      for (const line of group.lines) {
        const p = el('p');
        p.append(el('strong', '', line.lead), ' ' + line.text);
        section.append(p);
      }
      get('guide').append(section);
    }
  }
  const share = button('link', 'Copy link', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      status.textContent = 'Link copied';
    } catch { status.textContent = location.href; }
  });
  actions.append(share);
  if (a.model) {
    try { return viewModel(a.model); }
    catch { status.textContent = '3D view unavailable. Showing the saved preview.'; }
  }
  if (a.kind !== 'Video') host.append(picture(a, true));
  if (a.sound) {
    const play = el('button', 'primary', 'Play sound');
    tools.append(play);
    return audition(a.sound, play);
  }
  if (a.svg) {
    const save = button('download', 'Save PNG', async () => {
      try { download(await rasterizeIcon(host.querySelector('svg')!, 1024), a.id); }
      catch { status.textContent = 'Could not save this drawing.'; }
    }, 'primary');
    save.append('Save PNG');
    actions.prepend(save);
  }
  if (a.url || a.thumb) {
    const save = el('a', 'primary', a.model ? 'Save preview' : a.webm ? 'Download MP4' : 'Download');
    save.href = (a.url ?? a.thumb)!;
    save.download = a.group === 'flora' ? a.name + '.png' : a.id.split('/').pop()!;
    actions.prepend(save);
  }
  if (a.url && (a.kind === 'Audio' || a.kind === 'Video')) {
    const media = a.kind === 'Audio' ? el('audio') : el('video');
    media.controls = true;
    media.src = media instanceof HTMLVideoElement && a.webm && !media.canPlayType('video/mp4; codecs="avc1.640029, mp4a.40.2"') ? a.webm : a.url;
    media.onerror = () => { status.textContent = 'Preview unavailable. Download the original file to play it.'; };
    if (media instanceof HTMLVideoElement) {
      if (a.thumb) media.poster = a.thumb;
      if (a.captions) {
        const captions = el('track');
        captions.kind = 'captions'; captions.label = 'English'; captions.srclang = 'en';
        captions.src = a.captions;
        media.append(captions);
      }
      for (const [label, url] of [['WebM', a.webm], ['Captions', a.captions]]) {
        if (!url) continue;
        const link = el('a', 'workshop', 'Download ' + label);
        link.href = url;
        link.download = '';
        actions.append(link);
      }
      host.append(media);
    } else tools.append(media);
    return () => { media.pause(); media.onerror = null; media.removeAttribute('src'); media.load(); };
  }
  return () => {};
}
