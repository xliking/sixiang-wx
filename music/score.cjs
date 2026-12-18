// 《破阵》制作谱。用 Node 和 VSCO 2 CE 离线渲染，标准输出为 44.1 kHz 双声道 f32le。
// 乐器原始录音由 Sam Gossner、Simon Dalzell 等提供，CC0 1.0。
// https://github.com/sgossner/VSCO-2-CE
const fs = require('node:fs');
const path = require('node:path');
const wav = require('wav-decoder');
const library = process.argv[2];
const cues = process.argv[3] === 'cues';
const rate = 44100;
const frames = (cues ? 12 : 72) * rate;
const mix = new Float32Array(frames * 2);
const cache = new Map();

// MIDI 60 = C4。竖琴用科学音高，弦乐与管乐的文件名以 C3 表示中央 C。
const banks = {
  cello: ['Strings/Cello Section/susvib/susvib_', '_v3_1.wav', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3'],
  bow: ['Strings/Cello Section/spic/spic_', '_v2_RR1.wav', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3'],
  upbow: ['Strings/Cello Section/spic/spic_', '_v2_RR2.wav', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3'],
  strings: ['Strings/Violin Section/susVib/VlnEns_susVib_', '_v2.wav', 'G2 A2 B2 D3 F#3 A3 C4 E4 G4 B4 D5'],
  flick: ['Strings/Violin Section/Spic/VlnEns_Spic_', '_v2_rr1.wav', 'G2 A2 B2 D3 F#3 A3 C4 E4 G4'],
  harp: ['Strings/Harp/KSHarp_', '_mf.wav', 'A2 C3 E3 G3 B3 D4 F4 A4 C5 E5 G5'],
  horn: ['Brass/F Horn/sus/MOHorn_sus_', '_v3_1.wav', 'G1 A#1 D2 F2 A2 C3'],
  flute: ['Woodwinds/Flute/expvib/LDFlute_expvib_', '_v1_1.wav', 'A3 C4 E4 A4 C5'],
};
const drumFolder = 'VSCO 1 Percussion/drums/';
const giant = 'other/ethnic/giant/';
const drums = {
  deep: 'bass/bdrum_f_1.wav',
  skin: giant + 'mallet/EthnicLargeMallet_hit_f_1.wav',
  stick: giant + 'sticks/EthnicLargeSticks_hit_f_1.wav',
  rim: giant + 'sticks/EthnicLargeSticks_hit_f_2.wav',
  tenor: 'tenor/tenor_lower/tenor_f_1.wav',
};

function recording(voice, key) {
  let file = drumFolder + drums[voice];
  let pitch = 0;
  if (banks[voice]) {
    const [prefix, suffix, keys] = banks[voice];
    let distance = Infinity;
    for (const name of keys.split(' ')) {
      const octave = Number(name.slice(-1)) + (voice === 'harp' ? 1 : 2);
      const note = 12 * octave + 'C D EF G A B'.indexOf(name[0]) + Number(name.includes('#'));
      if (Math.abs(key - note) < distance) {
        distance = Math.abs(key - note);
        pitch = note;
        file = prefix + name + suffix;
      }
    }
  }
  if (!cache.has(file)) {
    const sample = wav.decode.sync(fs.readFileSync(path.join(library, file)));
    const [left, right = left] = sample.channelData;
    const sr = sample.sampleRate;
    let peak = 0;
    for (let i = 0; i < Math.min(left.length, sr * 2); i++) {
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    const first = left.findIndex(v => Math.abs(v) >= peak * 0.045);
    const start = Math.max(0, first - Math.round(sr * 0.006));
    const end = Math.min(left.length, start + Math.round(sr * (drums[voice] ? 0.14 : 0.42)));
    let power = 0;
    for (let i = start; i < end; i++) power += (left[i] ** 2 + right[i] ** 2) / 2;
    const level = Math.min(0.82 / peak, 0.12 / Math.sqrt(power / (end - start)));
    cache.set(file, { left, right, start, level, sr, pitch });
  }
  return cache.get(file);
}

// 时间和音长以八分音符为单位。跨越终止线的余响回到开头。
function play(voice, key, time, beats, level, pan = 0, tune = 0) {
  const a = recording(voice, key);
  const advance = a.sr / rate * 2 ** ((key - a.pitch + tune) / 12);
  const held = ['strings', 'cello', 'horn', 'flute'].includes(voice);
  const early = held ? 0.038 : 0;
  const onset = Math.round((time * 0.25 - early) * rate);
  const duration = beats * 0.25 + early;
  const release = held ? 0.126 : 0.06;
  const count = Math.min(Math.floor((a.left.length - 2 - a.start) / advance),
    Math.round((duration + release) * rate));
  const gain = level * a.level;
  const gainL = gain * Math.sqrt(1 - pan);
  const gainR = gain * Math.sqrt(1 + pan);
  for (let i = 0; i < count; i++) {
    const out = ((onset + i + frames) % frames) * 2;
    const pos = a.start + advance * i;
    const n = Math.floor(pos);
    const f = pos - n;
    const fade = Math.min(1, i / (held ? 1780 : 64), (count - i) / (release * rate));
    mix[out] += gainL * fade * (a.left[n] + (a.left[n + 1] - a.left[n]) * f);
    mix[out + 1] += gainR * fade * (a.right[n] + (a.right[n + 1] - a.right[n]) * f);
  }
}

// 6/8 拍，附点四分音符 = 80。旋律用 MIDI 音高，- 延音，. 休止。
const theme = [
  '62 - 65 69 - -', '67 - 65 62 - 60', '62 - - - 57 60', '62 - - . 60 62',
  '65 - 67 69 - 72', '67 - - 65 - 62', '60 - 62 60 - 57', '57 - - . . .',
];
const answer = [
  '69 - - 72 - 74', '72 - 69 67 - -', '65 - 67 69 - -', '62 - - - . 62',
  '65 - 69 72 - -', '74 - 72 69 - 67', '65 - 62 60 - 62', '62 - - . . .',
];
const bridge = [
  '. . 74 77 - -', '79 - 77 74 - -', '72 - 69 72 - 74', '69 - - - . .',
  '67 - 69 72 - -', '74 - - 72 - 69', '67 - 65 62 - 65', '69 - - . . .',
];
const ascent = [
  '62 - - . 60 62', '65 - - . 62 65', '67 - - 69 - 72', '69 - - - . .',
  '69 - 72 74 - -', '72 - 69 67 - 65', '67 - 69 72 - 74', '76 - - . . .',
];
const returnHome = [
  '74 - - 72 - 69', '67 - 65 62 - -', '65 - - 67 - 69', '62 - - - . .',
  '60 - 62 65 - -', '62 - - 60 - 57', '57 - - . . .', '. . . . . .',
];
const phrases = [
  [theme,      [38, 36, 38, 38, 34, 36, 33, 33], 'strings', 0.91],
  [answer,     [38, 36, 34, 38, 41, 36, 43, 38], 'strings', 1.00],
  [bridge,     [34, 38, 36, 33, 36, 38, 43, 33], 'flute',   0.73],
  [ascent,     [38, 41, 36, 33, 34, 36, 43, 33], 'strings', 0.89],
  [theme,      [38, 36, 38, 38, 34, 36, 33, 33], 'strings', 1.04],
  [returnHome, [34, 36, 41, 38, 34, 36, 33, 33], 'strings', 0.92],
];

function melody(phrase, notes, instrument, strength) {
  const line = notes.join(' ').split(' ');
  if (line.length !== 48) throw Error('每段应为八小节');
  line.forEach((note, i) => {
    if (!Number(note)) return;
    const start = phrase * 48 + i;
    let length = 1;
    while (line[i + length] === '-') length++;
    const accent = i % 3 === 0 ? 1 : 0.81;
    const key = Number(note) + (phrase === 4 ? 12 : 0);
    const wind = instrument === 'flute' && i < 36;
    play(wind ? 'flute' : 'strings', key, start, length - 0.14,
      strength * accent * (wind ? 0.93 : 0.82), -0.11);
    if (phrase === 4 && length >= 2) {
      play('strings', key - 12, start + 0.032, length - 0.21, 0.49, 0.25);
    } else if ((phrase === 0 || phrase === 3) && length >= 3) {
      play('horn', key - 12, start + 0.044, length - 0.22, 0.45, 0.19);
    }
  });
}

const rhythms = [
  ['D..M.s', 'M.sD..', 'D..T.s', 'M..Ms.'],
  ['D.sM.s', 'M.TD..', 'D..Mss', 'M.sT.s'],
  ['D.....', '...M..', 'M.....', '....ss'],
  ['M..M.s', 'M.sT.s', 'D..M.T', 'D.sMss'],
  ['D.sM.T', 'M.TD.s', 'D.TM.s', 'M..TsT'],
  ['D..T.s', 'M..D..', 'D.....', '...M.s'],
];
function march(p, bar, root, strength) {
  const t = p * 48 + bar * 6;
  const quiet = p === 2 || (p === 5 && bar >= 6);
  const rhythm = rhythms[p][bar % 4];
  const gain = strength * (bar === 0 ? 1.08 : 1);
  for (let k = 0; k < 6; k++) {
    const drum = rhythm[k];
    const at = t + k + [0, 0.018, -0.014, 0.012, 0.02, -0.01][k];
    if (drum === 'D') play('deep', 0, at, 4.9, gain * 0.91);
    if (drum === 'M' || drum === 'D') {
      play('skin', 0, at + 0.02, 2.2, gain * (drum === 'D' ? 0.81 : 0.69), 0.035, k ? -1 : -2);
    }
    if (drum === 'T') play('tenor', 0, at, 1.8, gain * 0.63, -0.18, -2);
    if (drum === 's') play(k % 2 ? 'stick' : 'rim', 0, at, 1.4, gain * 0.39, 0.21);
  }
  if (bar === 7 && p !== 1 && p !== 5) {
    play('tenor', 0, t + 4.5, 1.2, 0.39, -0.19);
    play('rim', 0, t + 5.52, 1.1, 0.52, 0.15);
  }
  if (quiet) {
    play('cello', root, t, 5.6, 0.57, 0.12);
    [0, 2, 3].forEach((k, i) => play('harp', root + [12, 19, 24][i], t + k, 4.4, 0.45 - 0.06 * i, 0.22));
    return;
  }
  const pulse = bar % 2 ? [0, 2, 3, 5] : [0, 1, 3, 4];
  pulse.forEach((k, i) => {
    const accent = k % 3 === 0;
    const key = root + (accent ? 0 : i === 1 ? 12 : 7);
    play(i % 2 ? 'upbow' : 'bow', key, t + k + (accent ? 0 : 0.024),
      accent ? 1.62 : 1.17, strength * (accent ? 0.79 : 0.53), 0.14);
  });
  if (p === 1 || p === 4 || (p === 3 && bar >= 4)) {
    play('cello', root, t, 5.6, 0.41, 0.06);
    for (const k of [2, 3, 5]) play('flick', root + (k === 3 ? 24 : 19), t + k, 1.18, 0.34, -0.32);
  } else {
    play('harp', root + 19, t + 3, 3.9, 0.36, 0.27);
  }
}

// 提示按固定时间分段。短促的摩擦声和敲击声配对，避免每次命中都重复乐句。
function rush(time, seconds, amount, rise) {
  let seed = 2049;
  let low = 0;
  let high = 0;
  for (let i = 0; i < seconds * rate; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = i / (seconds * rate);
    const sample = seed / 2147483648 - 1;
    const k = rise ? x : 1 - x;
    high += (0.07 + 0.42 * k * k) * (sample - high);
    low += 0.05 * (high - low);
    const air = (high - low) * amount * Math.sin(Math.PI * x) ** 2;
    const offset = 2 * (Math.round(rate * time) + i);
    mix[offset] += air * (1.14 - x * 0.28);
    mix[offset + 1] += air * (0.86 + x * 0.28);
  }
}

function effects() {
  play('stick', 0, 0, 1.4, 0.76, -0.16);
  play('tenor', 0, 0.45, 1.55, 0.72, 0.16);
  play('skin', 0, 0.96, 1.7, 1.03, 0, -3);
  rush(0, 0.22, 0.38, true);

  rush(1, 0.078, 0.68, false);
  play('rim', 0, 4.13, 0.71, 0.83, 0, 6);
  play('bow', 50, 4.16, 0.61, 0.46);
  rush(1.5, 0.112, 0.48, true);
  play('tenor', 0, 6.27, 0.69, 0.68, 0, 4);
  play('stick', 0, 8.01, 0.56, 0.51, 0, 10);
  rush(2.016, 0.17, 0.49, false);
  rush(2.5, 0.28, 0.36, true);
  play('harp', 74, 10.35, 1.32, 0.59);

  rush(3.5, 0.22, 0.53, true);
  play('deep', 0, 14.72, 2.5, 0.9);
  play('skin', 0, 14.75, 2.1, 1.11, 0, -4);
  [62, 69, 74].forEach((note, i) => play('harp', note, 14.5 + 0.29 * i, 2.3, 0.6));
  play('deep', 0, 20.02, 3, 1.14, 0, -4);
  play('bow', 38, 20.22, 2.1, 0.71);
  rush(5, 0.76, 0.31, false);

  // 胜、负、平分别以大三度、小三度、空五度结束。
  play('skin', 0, 26, 2.4, 0.86);
  [62, 66, 69, 74].forEach((note, i) => {
    play('harp', note, 26 + i * 0.61, 4, 0.66, i * 0.15 - 0.21);
    play('strings', note, 26.3 + i * 0.69, i === 3 ? 4.65 : 0.64, 0.6);
  });
  play('horn', 50, 28.4, 4.35, 0.47);
  play('cello', 53, 36.25, 1.86, 0.68);
  play('cello', 50, 38.25, 3.6, 0.65);
  play('harp', 50, 38.32, 3.7, 0.51);
  play('harp', 50, 44.04, 2.2, 0.7);
  play('harp', 57, 44.45, 1.8, 0.52);
}

if (cues) {
  effects();
} else {
  phrases.forEach(([notes, harmony, instrument, strength], p) => {
    melody(p, notes, instrument, strength);
    harmony.forEach((root, bar) => march(p, bar, root, strength));
  });
}

// 同一厅堂的早期反射。只在循环曲中让尾音跨越边界。
const dry = mix.slice();
for (const [delay, gain] of [[0.043, 0.11], [0.079, 0.08], [0.129, 0.047], [0.187, 0.03]]) {
  const offset = Math.round(delay * rate) * 2;
  for (let i = cues ? offset : 0; i < mix.length; i++) {
    mix[i] += dry[((i + dry.length - offset) % dry.length) ^ 1] * gain;
  }
}
for (let i = 0; i < mix.length; i++) mix[i] = 0.87 * Math.tanh(mix[i] * 1.18);
process.stdout.write(Buffer.from(mix.buffer));
