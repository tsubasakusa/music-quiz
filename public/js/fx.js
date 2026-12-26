// 全畫面特效：答對放煙火，答錯噴乾冰。
const canvas = document.getElementById('fx');
const ctx = canvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const COLORS = ['#ffc72c', '#d7331d', '#1b9c9a', '#ff9db0', '#b4d14a'];

let particles = [];
let frame = 0;
let last = 0;

const random = (min, max) => min + Math.random() * (max - min);

function start(added) {
  particles.push(...added);
  if (frame) return;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function tick(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  particles = particles.filter((p) => {
    p.age += dt;
    if (p.age < 0) return true;
    if (p.age >= p.life) return false;
    p.vx *= 1 - p.drag * dt;
    p.vy = p.vy * (1 - p.drag * dt) + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.draw(p, p.age / p.life);
    return true;
  });
  ctx.globalAlpha = 1;
  frame = particles.length ? requestAnimationFrame(tick) : 0;
}

/** 火花是三角形、圓形、半圓，跟場景的幾何圖形一致 */
function drawSpark(p, t) {
  ctx.globalAlpha = 1 - t * t * t;
  ctx.fillStyle = p.color;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.spin * p.age);
  ctx.beginPath();
  if (p.shape === 0) {
    ctx.moveTo(0, -p.size);
    ctx.lineTo(p.size, p.size);
    ctx.lineTo(-p.size, p.size);
  } else {
    ctx.arc(0, 0, p.size, 0, p.shape === 1 ? Math.PI * 2 : Math.PI);
  }
  ctx.fill();
  ctx.restore();
}

export function fireworks(bursts = 5) {
  if (reducedMotion.matches) return;
  const sparks = [];
  for (let b = 0; b < bursts; b++) {
    const x = random(0.1, 0.9) * innerWidth;
    const y = random(0.12, 0.6) * innerHeight;
    const color = COLORS[b % COLORS.length];
    for (let i = 0; i < 60; i++) {
      const angle = random(0, Math.PI * 2);
      const speed = random(80, 420);
      sparks.push({
        x, y, color,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: random(4, 9), shape: i % 3, spin: random(-8, 8), drag: 1.8, gravity: 160,
        age: -b * 0.28, life: random(0.9, 1.6), draw: drawSpark,
      });
    }
  }
  start(sparks);
}

// 霧氣先畫成一張圖再重複貼，比每格重算漸層省很多
const puff = document.createElement('canvas');
puff.width = puff.height = 128;
{
  const c = puff.getContext('2d');
  const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(214, 230, 236, 0.6)');
  gradient.addColorStop(1, 'rgba(214, 230, 236, 0)');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 128, 128);
}

function drawPuff(p, t) {
  const size = p.size * (1 + t * 2.2);
  ctx.globalAlpha = Math.sin(Math.PI * Math.min(t + 0.12, 1)) * 0.75;
  ctx.drawImage(puff, p.x - size / 2, p.y - size / 2, size, size);
}

/** 從畫面左右下角往中間噴 */
export function dryIce() {
  if (reducedMotion.matches) return;
  const puffs = [];
  for (let i = 0; i < 110; i++) {
    const side = i % 2 ? 1 : -1;
    puffs.push({
      x: side > 0 ? -30 : innerWidth + 30, y: innerHeight - random(0, 60),
      vx: side * random(0.4, 1.5) * innerWidth, vy: random(-260, -20),
      size: random(90, 190), drag: 1.9, gravity: 40,
      age: -random(0, 0.8), life: random(1.4, 2.6), draw: drawPuff,
    });
  }
  start(puffs);
}
