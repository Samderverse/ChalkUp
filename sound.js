// Your own sounds and music. Put files in the sounds folder and name them in sounds/list.json.
// Anything not listed keeps the built-in sound, so you can add them one at a time.
export function makeSounds() {
  const buf = {}; let list = null, tracks = [], el = null, gain = null, at = 0, wanted = false;
  const url = f => './sounds/' + f.split('/').map(encodeURIComponent).join('/');
  let ready = null; const load = ac => ready ||= fetchAll(ac);
  async function fetchAll(ac) {
    try { const r = await fetch('./sounds/list.json'); list = r.ok ? await r.json() : {}; } catch { list = {}; }
    tracks = [].concat(list.music || []).filter(Boolean);
    for (const [k, v] of Object.entries(list)) if (k !== 'music' && v) for (const f of [].concat(v)) {
      try { const r = await fetch(url(f)); if (r.ok) (buf[k] ||= []).push(await ac.decodeAudioData(await r.arrayBuffer())); } catch { /* keep the built-in one */ }
    }
    if (wanted) music(ac, true); document.dispatchEvent(new Event('soundsready'));
  }
  // Play a named sound. Returns false if there isn't one, so the caller can fall back.
  function play(ac, out, name, vol = 1, rate = 1) {
    const b = buf[name]; if (!ac || !b?.length) return false; if (vol < 0.01) return true;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b[Math.floor(Math.random() * b.length)]; s.playbackRate.value = rate; g.gain.value = Math.min(1.4, vol); s.connect(g).connect(out); s.start(); return true;
  }
  function music(ac, on) {
    wanted = on; if (!tracks.length || !ac) return;
    if (!el) {
      if (!on) return; el = new Audio(); el.preload = 'auto'; at = Math.floor(Math.random() * tracks.length); gain = ac.createGain(); gain.gain.value = 0.3;
      ac.createMediaElementSource(el).connect(gain).connect(ac.destination); el.src = url(tracks[at]);
      let fails = 0; const next = () => { at = (at + 1) % tracks.length; el.src = url(tracks[at]); if (wanted) el.play().catch(() => {}); };
      el.addEventListener('ended', () => { fails = 0; next(); }); el.addEventListener('error', () => { if (++fails < tracks.length) next(); });
    }
    if (on) el.play().catch(() => {}); else el.pause();
  }
  return { load, play, music, get: n => buf[n]?.[0], get tracks() { return tracks.length; } };
}
