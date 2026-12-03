// D ツールの紹介：アプリの本物の画面（capture/screens.mjs で撮ったもの）に寄って、紹介する所だけ照らす
// 1コマ目は「全部買うといくら」の画面（オチを先に）。最後は「あなたのはいくら？」と問いかけて締める
import React from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { useFonts } from './fonts';
import { Bg, Bgm, CX, Caption, EndCard, INK, Sfx, clamp, md, useSpring } from './parts';
import rects from '../public/app/rects.json';

type Rect = { x: number; y: number; w: number; h: number };
type Scene = { img: string; focus: Rect; cap: string; dur: number; taps?: [number, number, number][] };
export type ToolProps = { long: boolean; date: string };

const SHOT_W = 390; // 撮ったときの画面の幅（CSS の px）
const R = rects as unknown as Record<string, Rect>;
const steamBtn: Rect = { x: 48, y: 116, w: 170, h: 44 };
const firstRows: Rect = { x: 8, y: R.rows.y - 40, w: 374, h: 260 };
// 4本から選ぶ画面のカード（左上・右上・左下・右下）の中心
const quadAt = (i: number): [number, number] => [R.quad.x + (i % 2 ? 0.75 : 0.25) * R.quad.w, R.quad.y + (i < 2 ? 0.25 : 0.75) * R.quad.h];
// 気になるゲームの画面（2列×6段）の中心
const gridAt = (i: number): [number, number] => [R.grid.x + ((i % 2) + 0.5) * R.grid.w / 2, R.grid.y + (Math.floor(i / 2) + 0.5) * R.grid.h / 6];

const SHORT: Scene[] = [
  { img: '6-result-buy', focus: R.total, cap: 'ウィッシュリスト\n全部買うと…', dur: 50 },
  { img: '2-tapped', focus: R.grid, cap: 'セール前に\n気になるのをタップ', dur: 45, taps: [[...gridAt(0), 4], [...gridAt(3), 16], [...gridAt(5), 28]] },
  { img: '4-quad-picked', focus: R.quad, cap: '4本から\n1本選ぶだけ', dur: 75, taps: [[...quadAt(1), 14]] },
  { img: '6-result-buy', focus: R.total, cap: '全部でいくらか\nすぐ出る', dur: 60 },
  { img: '6-result-buy', focus: R.buyBar, cap: '☑した分だけの\n合計とお得額も', dur: 60 },
  { img: '6-result-buy', focus: steamBtn, cap: 'Steamに反映で\n買う順に並ぶ', dur: 55, taps: [[steamBtn.x + steamBtn.w / 2, steamBtn.y + steamBtn.h / 2, 20]] },
];
const LONG: Scene[] = [
  { img: '6-result-buy', focus: R.total, cap: 'ウィッシュリスト\n全部買うと…', dur: 60 },
  { img: '1-tap', focus: R.grid, cap: 'まず気になるのを\nタップ', dur: 90, taps: [[...gridAt(0), 20], [...gridAt(1), 36], [...gridAt(3), 52], [...gridAt(5), 68]] },
  { img: '3-quad', focus: R.quad, cap: '4本から\n一番欲しいのは？', dur: 90, taps: [[...quadAt(1), 45]] },
  { img: '4-quad-picked', focus: R.quad, cap: '一番いらないのは？', dur: 75, taps: [[...quadAt(2), 40]] },
  { img: '6-result-buy', focus: R.total, cap: '買う順のランキングと\n全部でいくらか', dur: 105 },
  { img: '7-buy-rows', focus: firstRows, cap: '買うものに☑', dur: 90, taps: [[R.rows.x + 12, R.rows.y + 12, 30]] },
  { img: '6-result-buy', focus: R.buyBar, cap: '☑した分の合計と\n定価からのお得額', dur: 90 },
  { img: '6-result-buy', focus: steamBtn, cap: 'Steamに反映すると\n☑したのが一番上に', dur: 90, taps: [[steamBtn.x + steamBtn.w / 2, steamBtn.y + steamBtn.h / 2, 30]] },
  { img: '6-result-buy', focus: steamBtn, cap: '「今から買う」の\nカテゴリも付く', dur: 75 },
];
const END = 90;
const scenes = (long: boolean) => (long ? LONG : SHORT);
export const toolLength = (p: ToolProps) => scenes(p.long).reduce((a, s) => a + s.dur, 0) + END;
const toolText = (p: ToolProps) => scenes(p.long).map((s) => s.cap).join('') + 'あなたのはいくら？ウィッシュリストの総額と買う順がわかるSteam Wishlist Ranker 無料・登録なしプロフィールのリンクからIsThereAnyDeal より非公式ツール';

// 画面の中の focus の所を、幅 targetW で (CX, cy) に置く。前の場面の続きから寄っていく
const Screen: React.FC<{ s: Scene; prev: Scene | null }> = ({ s, prev }) => {
  const frame = useCurrentFrame();
  const k = useSpring(0, 170, 16);
  const cy = 980;
  // 860×900 の枠に収まる大きさ。寄りすぎて画面の字がぼけないよう 3.6 倍まで
  const place = (f: Rect) => {
    const u = Math.min(860 / f.w, 900 / f.h, 3.6);
    return { u, x: CX - (f.x + f.w / 2) * u, y: cy - (f.y + f.h / 2) * u };
  };
  // 1つ目の場面は最初から寄った形（オチを先に）。同じ画面が続くときは前の場所から動く
  const a = place(!prev ? s.focus : prev.img === s.img ? prev.focus : { x: 0, y: s.focus.y - 300, w: SHOT_W, h: 700 });
  const b = place(s.focus);
  const u = interpolate(k, [0, 1], [a.u, b.u]);
  const x = interpolate(k, [0, 1], [a.x, b.x]);
  const y = interpolate(k, [0, 1], [a.y, b.y]);
  const spot = interpolate(frame, [8, 16], [0, 1], clamp);
  const pad = 10;
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Img src={staticFile(`app/${s.img}.png`)} style={{ position: 'absolute', left: x, top: y, width: SHOT_W * u, borderRadius: 30 * u / 2.77, boxShadow: '0 30px 80px rgba(0,0,0,.7)' }} />
      {/* スポットライト：紹介する所のまわりを暗く */}
      <div style={{ position: 'absolute', left: x + (s.focus.x - pad) * u, top: y + (s.focus.y - pad) * u, width: (s.focus.w + pad * 2) * u, height: (s.focus.h + pad * 2) * u, borderRadius: 26, border: `8px solid rgba(255,216,74,${spot})`, boxShadow: `0 0 0 4000px rgba(5,10,18,${0.6 * spot}), 0 0 40px rgba(255,216,74,${0.6 * spot})` }} />
      {(s.taps || []).map(([tx, ty, at], i) => <Tap key={i} x={x + tx * u} y={y + ty * u} at={at} />)}
    </AbsoluteFill>
  );
};

// 指で押した印（広がる輪）
const Tap: React.FC<{ x: number; y: number; at: number }> = ({ x, y, at }) => {
  const f = useCurrentFrame() - at;
  if (f < 0 || f > 18) return null;
  const r = interpolate(f, [0, 18], [30, 140]);
  return (
    <>
      <div style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `10px solid rgba(255,255,255,${interpolate(f, [0, 18], [0.9, 0])})` }} />
      <div style={{ position: 'absolute', left: x - 34, top: y - 34, width: 68, height: 68, borderRadius: '50%', background: `rgba(255,216,74,${interpolate(f, [0, 10, 18], [0.95, 0.8, 0])})`, border: `6px solid ${INK}` }} />
    </>
  );
};

export const Tool: React.FC<ToolProps> = (p) => {
  useFonts(toolText(p));
  const list = scenes(p.long);
  let at = 0;
  const starts = list.map((s) => { const t = at; at += s.dur; return t; });
  return (
    <AbsoluteFill style={{ background: INK }}>
      <Bg />
      {list.map((s, i) => (
        <Sequence key={i} from={starts[i]} durationInFrames={s.dur}>
          <Screen s={s} prev={i ? list[i - 1] : null} />
          <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 520, background: 'linear-gradient(180deg, rgba(11,20,32,.96) 0%, rgba(11,20,32,.9) 65%, rgba(11,20,32,0) 100%)' }} />
          <Caption text={s.cap} size={s.cap.split('\n').some((l) => l.length > 8) ? 84 : 100} top={170} still={i === 0} />
        </Sequence>
      ))}
      <Sequence from={at} durationInFrames={END}><EndCard lead={'あなたのは\nいくら？'} date={md(p.date)} /></Sequence>

      <Bgm />
      <Sfx name="don" at={0} />
      {list.map((s, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Sfx name="whoosh" at={starts[i]} volume={0.22} />}
          {(s.taps || []).map(([, , t], j) => <Sfx key={j} name="pop" at={starts[i] + t} volume={0.25} />)}
        </React.Fragment>
      ))}
      <Sfx name="ding" at={at} volume={0.28} />
      <Sfx name="sparkle" at={at + 14} volume={0.22} />
    </AbsoluteFill>
  );
};

