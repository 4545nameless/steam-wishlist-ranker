// C 参加型：4本から1本選んでコメントで答えてもらう（アプリの「4本から選ぶ」と同じ考え方）
// 1コマ目から問いを出す。4本を順に照らして値段を見せ、最後にコメントで番号を聞く
// 短い版は1問、長い版は3問（最後に「①③② みたいに」答えてもらう）
import React from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { BIG, SMALL, useFonts } from './fonts';
import { Bg, Bgm, CX, Caption, Chip, Discount, EndCard, GOLD, INK, Sfx, clamp, md, useSpring, type Game } from './parts';

export type PickProps = { long: boolean; date: string; rounds: { q: string[]; games: Game[] }[] };

const POP = 24; // 4本が出てくる
const SPOT_SHORT = 60;
const SPOT_LONG = 48;
const COUNT = 60; // 3・2・1（短い版だけ）
const NEXT = 24; // 長い版の「次！」
const ASK = 75;
const END = 90;
const NUMS = ['①', '②', '③', '④'];

const roundLen = (long: boolean) => POP + 4 * (long ? SPOT_LONG : SPOT_SHORT) + (long ? NEXT : COUNT);
export const pickLength = (p: PickProps) => p.rounds.length * roundLen(p.long) + ASK + END;
export const pickText = (p: PickProps) => [
  ...p.rounds.flatMap((r) => [...r.q, ...r.games.flatMap((g) => [g.name, g.orig, g.fin])]), ...NUMS,
  '321次！コメントで番号を教えて例：みたいに問目', 'ウィッシュリストの総額と買う順がわかる4本から選ぶだけで並ぶ', 'Steam Wishlist Ranker 無料・登録なしプロフィールのリンクから', 'IsThereAnyDeal より非公式ツール時点',
].join('');

// 2×2 のカード
const SLOT = [[CX - 345, 450], [CX + 15, 450], [CX - 345, 930], [CX + 15, 930]];
const CW = 330;

const Round: React.FC<{ r: { q: string[]; games: Game[] }; long: boolean; no: number; total: number }> = ({ r, long, no, total }) => {
  const frame = useCurrentFrame();
  const spot = long ? SPOT_LONG : SPOT_SHORT;
  const lit = frame >= POP && frame < POP + 4 * spot ? Math.floor((frame - POP) / spot) : -1;
  const after = frame >= POP + 4 * spot;
  const g = lit >= 0 ? r.games[lit] : null;
  return (
    <AbsoluteFill>
      <Bg id={(g || r.games[0]).id} />
      {total > 1 && <div style={{ position: 'absolute', left: 40, top: 168, fontFamily: BIG, fontSize: 46, color: '#fff', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill' }}>{no}/{total}問目</div>}
      <Caption text={r.q[0]} size={70} top={150} still left={CX - 330} width={660} />
      <Caption text={r.q[1]} size={112} top={236} color={GOLD} still left={CX - 380} width={760} />
      {r.games.map((x, i) => <Slot key={x.id} g={x} i={i} lit={lit} after={after} />)}
      {g && (
        <Sequence from={POP + lit * spot} durationInFrames={spot} layout="none">
          <Info g={g} />
        </Sequence>
      )}
      {!long && after && <Count from={POP + 4 * spot} />}
      {long && after && <AbsoluteFill style={{ zIndex: 10 }}><Caption text={no < total ? '次！' : 'どれにした？'} size={150} top={800} color={GOLD} delay={POP + 4 * spot} /></AbsoluteFill>}
    </AbsoluteFill>
  );
};

const Slot: React.FC<{ g: Game; i: number; lit: number; after: boolean }> = ({ g, i, lit, after }) => {
  const s = useSpring(i * 5, 300, 12);
  const on = lit === i;
  const dim = lit >= 0 && !on;
  const [left, top] = SLOT[i];
  return (
    <div style={{ position: 'absolute', left, top, width: CW, scale: String(interpolate(s, [0, 1], [0.2, 1]) * (on ? 1.1 : 1)), zIndex: on ? 2 : 1, filter: dim ? 'brightness(.45) saturate(.5)' : 'none', transition: 'none' }}>
      <Img src={staticFile(`games/${g.id}.jpg`)} style={{ width: CW, height: CW * 1.36, objectFit: 'cover', objectPosition: 'center 20%', borderRadius: 18, border: `8px solid ${on ? GOLD : INK}`, boxShadow: on ? `0 0 0 6px ${INK}, 0 0 60px ${GOLD}` : '0 16px 40px rgba(0,0,0,.6)', display: 'block' }} />
      <div style={{ position: 'absolute', left: -18, top: -26, fontFamily: BIG, fontSize: 96, color: on || after ? GOLD : '#fff', WebkitTextStroke: `14px ${INK}`, paintOrder: 'stroke fill', lineHeight: 1 }}>{NUMS[i]}</div>
      <div style={{ position: 'absolute', right: -10, bottom: 14, fontFamily: BIG, fontSize: 58, color: GOLD, WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill' }}>{g.fin}</div>
    </div>
  );
};

// 照らしている1本の名前と値引き（4本の下）
const Info: React.FC<{ g: Game }> = ({ g }) => (
  <div style={{ position: 'absolute', left: CX - 440, width: 880, top: 1400, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 20 }}>
    <div style={{ fontFamily: SMALL, fontWeight: 900, fontSize: g.name.length > 14 ? 38 : 46, color: '#fff', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill', whiteSpace: 'nowrap', maxWidth: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.name}</div>
    <Discount pct={g.pct} size={52} />
  </div>
);

const Count: React.FC<{ from: number }> = ({ from }) => {
  const frame = useCurrentFrame() - from;
  const n = frame < 20 ? '3' : frame < 40 ? '2' : '1';
  return (
    <AbsoluteFill style={{ zIndex: 10, background: `rgba(5,10,18,${interpolate(frame, [0, 6], [0, 0.45], clamp)})` }}>
      <div key={n} style={{ position: 'absolute', left: CX - 300, width: 600, top: 620, textAlign: 'center', fontFamily: BIG, fontSize: 420, color: '#fff', WebkitTextStroke: `44px ${INK}`, paintOrder: 'stroke fill', scale: String(interpolate(frame % 20, [0, 5], [1.6, 1], clamp)) }}>{n}</div>
    </AbsoluteFill>
  );
};

const Ask: React.FC<{ long: boolean; rounds: PickProps['rounds'] }> = ({ long, rounds }) => (
  <AbsoluteFill>
    <Bg id={rounds[rounds.length - 1].games[0].id} />
    <Caption text={'コメントで\n番号を教えて'} size={120} top={420} />
    {long && <div style={{ position: 'absolute', left: CX - 300, width: 600, top: 760, display: 'flex', justifyContent: 'center' }}><Chip size={56} bg={GOLD} delay={8}>例：①③② みたいに</Chip></div>}
    <div style={{ position: 'absolute', left: CX - 440, width: 880, top: long ? 900 : 780, display: 'flex', justifyContent: 'center', gap: 16 }}>
      {rounds[rounds.length - 1].games.map((g, i) => (
        <div key={g.id} style={{ position: 'relative' }}>
          <Img src={staticFile(`games/${g.id}.jpg`)} style={{ width: 190, height: 285, objectFit: 'cover', borderRadius: 12, border: `6px solid ${INK}` }} />
          <div style={{ position: 'absolute', left: -6, top: -18, fontFamily: BIG, fontSize: 66, color: GOLD, WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill' }}>{NUMS[i]}</div>
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

export const Pick: React.FC<PickProps> = (p) => {
  useFonts(pickText(p));
  const R = roundLen(p.long);
  const t = p.rounds.length * R;
  const spot = p.long ? SPOT_LONG : SPOT_SHORT;
  return (
    <AbsoluteFill style={{ background: INK }}>
      {p.rounds.map((r, k) => (
        <Sequence key={k} from={k * R} durationInFrames={R}><Round r={r} long={p.long} no={k + 1} total={p.rounds.length} /></Sequence>
      ))}
      <Sequence from={t} durationInFrames={ASK}><Ask long={p.long} rounds={p.rounds} /></Sequence>
      <Sequence from={t + ASK} durationInFrames={END}><EndCard lead={'4本から選ぶだけで\nウィッシュリストが並ぶ'} date={md(p.date)} /></Sequence>

      <Bgm />
      {p.rounds.map((_, k) => (
        <React.Fragment key={k}>
          {[0, 1, 2, 3].map((i) => <Sfx key={'p' + i} name="pop" at={k * R + i * 5} volume={0.22} />)}
          {[0, 1, 2, 3].map((i) => <Sfx key={'w' + i} name="whoosh" at={k * R + POP + i * spot} volume={0.22} />)}
          {!p.long && [0, 20, 40].map((d) => <Sfx key={'t' + d} name="tick" at={k * R + POP + 4 * spot + d} />)}
          {p.long && <Sfx name="don" at={k * R + POP + 4 * spot} />}
        </React.Fragment>
      ))}
      <Sfx name="ding" at={t} volume={0.28} />
      <Sfx name="sparkle" at={t + ASK + 14} volume={0.22} />
    </AbsoluteFill>
  );
};
