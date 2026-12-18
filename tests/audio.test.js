const test = require('node:test');
const assert = require('node:assert/strict');

function game(t) {
  const played = [];
  const player = {
    starts: 0, paused: true, time: 0,
    onError(fn) { this.error = fn; },
    play() { this.starts++; this.paused = false; },
    pause() { this.paused = true; },
    stop() { this.paused = true; this.time = 0; },
  };
  const param = { cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
  const ctx = {
    state: 'running', currentTime: 1, sampleRate: 44100,
    createGain: () => ({ gain: { ...param }, connect() {} }),
    createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => ({ connect() {}, start: (_, at, duration) => played.push([at, duration]) }),
    decodeAudioData: (_, done) => done({ duration: 12 }),
  };
  let visible, read;
  let reads = 0;
  global.wx = {
    createInnerAudioContext: () => player,
    createWebAudioContext: () => ctx,
    getFileSystemManager: () => ({ readFile(options) { reads++; read = options; } }),
  };
  global.SiXiang = { Platform: { onVisibilityChange(fn) { visible = fn; } } };
  const id = require.resolve('../src/audio.js');
  require(id);
  t.after(() => {
    delete global.wx;
    delete global.SiXiang;
    delete require.cache[id];
  });
  const { Audio, Settings } = global.SiXiang;
  Audio.unlock();
  const loaded = () => {
    assert.equal(read.filePath, 'src/sounds/pozhen-cues.mp3');
    read.success({ data: new ArrayBuffer(1) });
  };
  return { Audio, Settings, player, played, visible, loaded, fail: () => read.fail(), count: () => reads };
}

test('battle music resumes at the same point and restarts for a new match', t => {
  const { Audio, Settings, player, visible } = game(t);
  Audio.setSceneBGM('arena');
  assert.equal(player.starts, 0);
  Audio.setSceneBGM('battle', { mode: 'arena' });
  assert.equal(player.src, 'src/sounds/pozhen.mp3');
  assert.equal(player.loop, true);
  player.time = 19;
  visible(false);
  assert.equal(player.paused, true);
  visible(true);
  assert.equal(player.time, 19);
  assert.equal(player.paused, false);
  Settings.set('bgmVolume', 0.5);
  assert.equal(player.volume, 0.21);
  assert.equal(player.starts, 2);
  Settings.set('sfxEnabled', false);
  Audio.playSfx('victory');
  visible(true);
  assert.equal(player.paused, true);
  Audio.setSceneBGM('battle', { mode: 'duel' });
  assert.equal(player.time, 0);
  assert.equal(player.starts, 3);
  Settings.set('muted', true);
  assert.equal(player.paused, true);
  Audio.setSceneBGM('map');
  Settings.set('muted', false);
  assert.equal(player.paused, true);
});

test('delayed cue loading cannot play the opening after leaving battle', t => {
  const { Audio, played, loaded } = game(t);
  Audio.setSceneBGM('battle');
  Audio.playSfx('battle_start');
  Audio.setSceneBGM('map');
  loaded();
  assert.deepEqual(played, []);
});

test('muting music preserves cues and simultaneous hits share a cooldown', t => {
  const { Audio, Settings, player, played, loaded } = game(t);
  Settings.set('bgmEnabled', false);
  Audio.setSceneBGM('battleLoading');
  loaded();
  Audio.setSceneBGM('battle');
  for (const name of ['battle_start', 'spear_thrust', 'bow_shoot', 'ultimate', 'defeat']) Audio.playSfx(name);
  assert.equal(player.starts, 0);
  assert.deepEqual(played.map(cue => cue[0]), [0, 1.5, 3.5, 9]);
});

test('an unavailable cue file retries on a new match, not on each event', t => {
  const { Audio, fail, count, loaded, played } = game(t);
  Audio.setSceneBGM('battle');
  fail();
  Audio.playSfx('draw');
  assert.equal(count(), 1);
  Audio.setSceneBGM('battle');
  assert.equal(count(), 2);
  loaded();
  Audio.playSfx('draw');
  assert.deepEqual(played, [[11, 0.97]]);
});
