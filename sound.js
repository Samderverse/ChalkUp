// Your own sounds and music. Put files in the sounds folder and name them in sounds/list.json.
// Anything not listed keeps the built-in sound, so you can add them one at a time.
export function makeSounds() {
  const buf = {}; let list = null, tracks = [], el = null, gain = null, at = 0, wanted = false, level = 0.5, src = '';
  const url = f => './sounds/' + f.split('/').map(encodeURIComponent).join('/');
  let ready = null; const load = ac => ready ||= fetchAll(ac);
  async function fetchAll(ac) {
    try { const r = await fetch('./sounds/list.json'); list = r.ok ? await r.json() : {}; } catch { list = {}; }
    tracks = [].concat(list.music || []).filter(Boolean);
    for (const [k, v] of Object.entries(list)) if (k !== 'music' && v) for (const f of [].concat(v)) {
      try { const r = await fetch(url(f)); if (r.ok) (buf[k] ||= []).push(await ac.decodeAudioData(await r.arrayBuffer())); } catch { /* keep the built-in one */ }
    }
    await findOwn(); if (wanted) music(ac, true); document.dispatchEvent(new Event('soundsready'));
  }
  // Play a named sound. Returns false if there isn't one, so the caller can fall back.
  function play(ac, out, name, vol = 1, rate = 1) {
    const b = buf[name]; if (!ac || !b?.length) return false; if (vol < 0.01) return true;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b[Math.floor(Math.random() * b.length)]; s.playbackRate.value = rate; g.gain.value = Math.min(1.4, vol); s.connect(g).connect(out); s.start(); return true;
  }
  // Your own track: kept in this browser only, never uploaded or shared
  const db = () => new Promise((ok, no) => { const q = indexedDB.open('chalkup', 1); q.onupgradeneeded = () => q.result.createObjectStore('music'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('music', mode), q = fn(t.objectStore('music')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = () => no(t.error); }); };
  let own = null, ownUrl = '';
  async function findOwn() { if (own) return own; try { own = await tx('readonly', s => s.get('track')) || null; } catch { own = null; } return own; }
  async function setOwn(ac, file) {
    own = file ? { name: file.name, blob: file } : null; let kept = true;
    try { if (file) { own.blob = new Blob([await file.arrayBuffer()], { type: file.type || 'audio/mpeg' }); await tx('readwrite', s => s.put(own, 'track')); } else await tx('readwrite', s => s.delete('track')); } catch { kept = false; }
    if (el) { el.pause(); el.removeAttribute('src'); src = ''; } if (ownUrl) { URL.revokeObjectURL(ownUrl); ownUrl = ''; } if (ac) music(ac, wanted); return kept;
  }
  const next = () => { if (own) return ownUrl ||= URL.createObjectURL(own.blob); if (!tracks.length) return ''; at = (at + 1) % tracks.length; return url(tracks[at]); };
  function music(ac, on, vol = level) {
    wanted = on; level = vol; if (gain) gain.gain.setTargetAtTime(vol * vol, ac.currentTime, 0.1);
    if (!on || !ac || (!own && !tracks.length)) { el?.pause(); return; }
    if (!el) {
      el = new Audio(); at = Math.floor(Math.random() * Math.max(1, tracks.length)); gain = ac.createGain(); gain.gain.value = vol * vol; ac.createMediaElementSource(el).connect(gain).connect(ac.destination);
      let fails = 0; const go = () => { src = el.src = next(); if (wanted && src) el.play().catch(() => {}); };
      el.addEventListener('ended', () => { fails = 0; go(); }); el.addEventListener('error', () => { if (src && ++fails < Math.max(2, tracks.length)) go(); });
    }
    if (!src) src = el.src = next(); if (el.paused) el.play().catch(() => {});
  }
  return { load, play, music, setOwn, findOwn, get own() { return own?.name || ''; }, get: n => buf[n]?.[0], get tracks() { return tracks.length; } };
}
