// Dàn quạt chỉnh thử, và phần tự lấy bản mới nhất từ GitHub.
{
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2, N = 6, LEDS = 24;

/* ---------- Màu và hiệu ứng ---------- */
const PALS = {
  neon:   ['Tím, hồng, xanh', ['#6a2bff', '#ff3cac', '#00d9ff']],
  rain:   ['Cầu vồng', ['#ff1f3d', '#ffd000', '#15e06a', '#16a0ff', '#a530ff']],
  fire:   ['Lửa', ['#ff1e00', '#ff8a00', '#ffd36b']],
  sea:    ['Đại dương', ['#0036ff', '#00b7ff', '#4dffd2']],
  aurora: ['Cực quang', ['#00ff85', '#00c2b8', '#8b3dff']],
  ice:    ['Trắng băng', ['#ffffff', '#8cc8ff', '#3b6bff']],
};
for (const k in PALS) PALS[k][2] = PALS[k][1].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const mod = x => x - Math.floor(x);
// Lấy màu ở vị trí x trên bảng màu khép vòng.
const tone = (p, x) => {
  const c = PALS[p][2], f = mod(x) * c.length, i = Math.floor(f), m = f - i, a = c[i % c.length], b = c[(i + 1) % c.length];
  return [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * m);
};
const dim = (c, v) => c.map(x => x * v);
// Mỗi hiệu ứng nhận: bảng màu, quạt thứ mấy, góc 0..1 (0 ở trên, theo chiều kim đồng hồ), là tâm hay viền, thời gian.
const FX = {
  spin:   ['Xoay', (p, i, a, hub, t) => tone(p, (hub ? -a : a) - t * .35 + i * .08)],
  comet:  ['Sao băng', (p, i, a, hub, t) => {
    const d = mod((hub ? 1 - a : a) - t * .55 - i / N), v = Math.pow(d, 3.2);
    return dim(tone(p, i / N + t * .06), .05 + v);
  }],
  wave:   ['Sóng', (p, i, a, hub, t) => {
    const x = (i + .5 + Math.sin(a * TAU) * (hub ? .2 : .5)) / N;
    return tone(p, x * 1.1 - t * .3);
  }],
  breath: ['Nhịp thở', (p, i, a, hub, t) => dim(tone(p, Math.floor(t * .35) / 3 + .02), .06 + .94 * Math.pow(Math.sin(mod(t * .35) * Math.PI), 2))],
  ripple: ['Tâm lan ra', (p, i, a, hub, t) => {
    const r = Math.abs(i - (N - 1) / 2) + (hub ? 0 : .5), v = mod(t * .5 - r * .22);
    return dim(tone(p, r * .16 - t * .12), .12 + .88 * Math.pow(v, 1.6));
  }],
  sides:  ['Tâm và hai bên', (p, i, a, hub, t) => {
    const c = PALS[p][2], beat = .82 + .18 * Math.sin(t * 2 + (hub ? 0 : 1.6));
    if (hub) return dim(c[1], beat);
    return dim(Math.sin(a * TAU) < 0 ? c[0] : c[c.length - 1], beat);
  }],
};

/* ---------- Trạng thái ---------- */
const fans = Array.from({ length: N }, () => ({ fx: 'spin', pal: 'neon' }));
let chosen = -1, speed = .45, clock = 1.3;
const still = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Vẽ ---------- */
const view = $('fans'), g = view.getContext('2d'), air = $('air').getContext('2d');
const S = 360, tint = Object.assign(document.createElement('canvas'), { width: S, height: S }), q = tint.getContext('2d');
const pic = {};
let cell = 0, gap = 0, cols = N, ready = false;

const layout = () => {
  const w = view.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
  cols = w < 620 ? 3 : N;
  gap = w * .012;
  cell = (w - gap * (cols - 1)) / cols;
  const rows = N / cols, h = cell * rows + gap * (rows - 1);
  view.style.height = h + 'px';
  view.width = Math.round(w * dpr); view.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  [...$('picks').children].forEach((b, i) => {
    const [x, y] = place(i);
    Object.assign(b.style, { left: x + 'px', top: y + 'px', width: cell + 'px', height: cell + 'px' });
  });
  draw();
};
const place = i => [(i % cols) * (cell + gap), Math.floor(i / cols) * (cell + gap)];
const css = c => `rgb(${c.map(v => Math.min(255, v | 0)).join()})`;

// Tô ánh đèn: vòng màu theo từng LED, cắt theo mặt nạ thật của quạt rồi cộng sáng lên ảnh.
const shine = (fan, i, hub, x, y) => {
  const f = FX[fan.fx][1], ring = q.createConicGradient(-Math.PI / 2, S / 2, S / 2);
  let sum = [0, 0, 0];
  for (let k = 0; k <= LEDS; k++) {
    const c = f(fan.pal, i, (k % LEDS) / LEDS, hub, clock);
    ring.addColorStop(k / LEDS, css(c));
    if (k < LEDS) sum = sum.map((v, n) => v + c[n] / LEDS);
  }
  q.globalCompositeOperation = 'copy'; q.fillStyle = ring; q.fillRect(0, 0, S, S);
  q.globalCompositeOperation = 'destination-in'; q.drawImage(pic.mask, hub ? S : 0, 0, S, S, 0, 0, S, S);
  g.globalCompositeOperation = 'lighter'; g.drawImage(tint, x, y, cell, cell);
  g.globalCompositeOperation = 'source-over';
  return sum;
};

const draw = () => {
  if (!ready || !cell) return;
  g.clearRect(0, 0, view.clientWidth, view.clientHeight);
  air.globalCompositeOperation = 'source-over'; air.fillStyle = '#100f30'; air.fillRect(0, 0, 64, 40);
  air.globalCompositeOperation = 'lighter';
  const box = $('air').getBoundingClientRect(), at = view.getBoundingClientRect();
  const frame = still.matches ? 0 : Math.floor(clock * 26) % 12, r = cell * .8;
  fans.forEach((fan, i) => {
    const [x, y] = place(i);
    g.drawImage(pic.fan, x, y, cell, cell);
    g.drawImage(pic.spin, frame % 6 * 288, Math.floor(frame / 6) * 288, 288, 288, x + cell * .1, y + cell * .1, r, r);
    const a = shine(fan, i, false, x, y), b = shine(fan, i, true, x, y);
    // Ánh sáng hắt ra nền trang, vẽ ở cỡ rất nhỏ rồi để trình duyệt phóng lên cho mềm.
    const c = a.map((v, n) => (v + b[n]) * .2), ax = (at.left - box.left + x + cell / 2) / box.width * 64, ay = (at.top - box.top + y + cell / 2) / box.height * 40;
    const glow = air.createRadialGradient(ax, ay, 0, ax, ay, 22);
    glow.addColorStop(0, css(c)); glow.addColorStop(.45, css(dim(c, .38))); glow.addColorStop(1, '#000');
    air.fillStyle = glow; air.fillRect(0, 0, 64, 40);
  });
};

let last = 0, seen = true;
const loop = now => {
  if (!seen || document.hidden || still.matches) { last = 0; return; }
  requestAnimationFrame(loop);
  if (last && now - last < 24) return;
  if (last) clock += Math.min(.1, (now - last) / 1000) * (.15 + speed * 1.9);
  last = now; draw();
};
let running = false;
const wake = () => { last = 0; if (!running) { running = true; requestAnimationFrame(n => { running = false; loop(n); }); } };

/* ---------- Nút ---------- */
const press = (box, key) => [...box.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.k === key));
const sync = () => {
  const now = fans[Math.max(0, chosen)];
  press($('fx'), now.fx); press($('pal'), now.pal);
  [...$('picks').children].forEach((b, i) => b.setAttribute('aria-pressed', i === chosen));
  $('scope').textContent = chosen < 0 ? 'Hiệu ứng cho cả dàn' : `Hiệu ứng cho quạt ${chosen + 1}`;
  if (still.matches) draw();
};
const button = (box, key, set) => {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.k = key; b.onclick = set; box.append(b); return b;
};
const apply = part => { (chosen < 0 ? fans : [fans[chosen]]).forEach(f => Object.assign(f, part)); sync(); };
for (const k in FX) button($('fx'), k, () => apply({ fx: k })).textContent = FX[k][0];
for (const k in PALS) {
  const b = button($('pal'), k, () => apply({ pal: k }));
  b.ariaLabel = b.title = PALS[k][0];
  b.style.background = `linear-gradient(90deg,${PALS[k][1].join()})`;
}
fans.forEach((_, i) => button($('picks'), i, () => { chosen = chosen === i ? -1 : i; sync(); }).ariaLabel = `Chỉnh riêng quạt ${i + 1}`);
$('speed').oninput = e => { speed = e.target.value / 100; };
sync();

const load = (k, src) => { const im = new Image(); im.src = src; pic[k] = im; return im.decode(); };
Promise.all([load('fan', 'img/fan.webp'), load('mask', 'img/mask.webp'), load('spin', 'img/spin.webp')]).then(() => {
  ready = true; layout(); wake();
}).catch(() => { document.querySelector('.rig').hidden = true; });
const size = new ResizeObserver(layout); size.observe(view.parentNode);
const near = new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) wake(); }); near.observe(view);
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
still.addEventListener('change', wake);

/* ---------- Chép ---------- */
const copy = (btn, text, done) => btn.addEventListener('click', async () => {
  const old = btn.textContent;
  try { await navigator.clipboard.writeText(text()); btn.textContent = done; } catch { btn.textContent = 'Không chép được'; }
  setTimeout(() => { btn.textContent = old; }, 2000);
});
copy($('copy'), () => $('sha').textContent, 'Đã chép');
copy($('share'), () => location.href.split('#')[0], 'Đã chép');
if (!/Windows/.test(navigator.userAgent)) document.querySelector('.away').hidden = false;

/* ---------- Bản mới nhất ---------- */
// Số ghi sẵn trong trang là bản lúc dựng trang. GitHub trả lời thì thay bằng bản mới nhất, không thì nút vẫn tải được.
const put = (sel, text) => document.querySelectorAll(sel).forEach(e => { e.textContent = text; });
fetch('https://api.github.com/repos/FastLiu/fastliu-releases/releases/latest').then(r => r.ok ? r.json() : null).then(r => {
  const a = r?.assets?.find(x => /^FASTLIU-[\d.]+-setup\.exe$/.test(x.name));
  const sha = /^sha256:([0-9a-f]{64})$/.exec(a?.digest || '')?.[1];
  if (!a || !sha || !a.browser_download_url.startsWith('https://github.com/FastLiu/fastliu-releases/releases/download/')) return;
  document.querySelectorAll('[data-get]').forEach(e => { e.href = a.browser_download_url; });
  put('[data-ver]', r.tag_name.replace(/^v/, ''));
  put('[data-size]', Math.round(a.size / 1048576) + ' MB');
  put('[data-file]', a.name);
  $('cmd').textContent = 'Get-FileHash ' + a.name;
  $('sha').textContent = sha.toUpperCase();
}).catch(() => {});
}
