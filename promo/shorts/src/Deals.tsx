// A 値下げ速報・B 条件つき◯選：ゲームを1本ずつテンポよく見せる
// 1コマ目から1本目のゲームと値引きを出す（タイトルだけの表紙を作らない）
// 短い版：1本 2.5 秒（5拍）。長い版：1本 5 秒で、評価・発売年・セールの終わり・過去最安値を足す
import React from 'react';
import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { BIG, SMALL, useFonts } from './fonts';
import { Bg, Bgm, CX, Capsule, Caption, Chip, Discount, EndCard, GOLD, INK, LIME, RED, Sfx, Stamp, clamp, md, useSpring, type Game } from './parts';

export type DealsProps = { kind: 'A' | 'B'; long: boolean; date: string; title: string[]; games: Game[] };

export const SHORT_CARD = 75;
export const LONG_CARD = 150;
export const END = 90;
export const dealsLength = (p: DealsProps) => p.games.length * (p.long ? LONG_CARD : SHORT_CARD) + END;

export const dealsText = (p: DealsProps) => [
  ...p.title, ...p.games.flatMap((g) => [g.name, g.orig, g.fin, g.low, g.review, String(g.year), g.end]),
  'Steam セール中安すぎる本円以下本目', 'ウィッシュリストの総額と買う順がわかる全部買ったらいくら？', 'Steam Wishlist Ranker 無料・登録なしプロフィールのリンクから', 'IsThereAnyDeal より非公式ツール', '過去最安値と同じセールは発売最安値', '評価定価',
].join('');

const endText = (end: string) => { if (!end) return ''; const [d, t] = end.split(' '); return `セールは${md(d)} ${Number(t.split(':')[0])}時まで`; };

const Card: React.FC<{ g: Game; long: boolean; i: number; n: number }> = ({ g, long, i, n }) => {
  const frame = useCurrentFrame();
  // 長い版は絵を左に寄せ、右にチップを縦に並べる
  const w = long ? 380 : 480;
  const top = long ? 400 : 430;
  const capLeft = long ? 70 : CX - w / 2;
  const capBottom = top + w * 1.5;
  const enter = useSpring(0, 240, 14);
  const strike = interpolate(frame, [12, 20], [0, 100], clamp);
  const side = i % 2 ? 1 : -1;
  return (
    <AbsoluteFill>
      <Bg id={g.id} />
      <Capsule id={g.id} w={w} left={capLeft} top={top} rotate={side * 2}
        style={{ translate: `${interpolate(enter, [0, 1], [side * -700, 0])}px 0`, scale: String(interpolate(enter, [0, 1], [0.85, 1])) }} />
      <div style={{ position: 'absolute', left: capLeft + w - 150, top: top - 40 }}><Discount pct={g.pct} size={long ? 96 : 120} delay={8} /></div>
      {g.atLow && <div style={{ position: 'absolute', left: capLeft - 40, top: capBottom - 150 }}><Stamp text="過去最安値" size={long ? 56 : 70} delay={long ? 40 : 30} /></div>}
      {/* 名前と値段 */}
      <div style={{ position: 'absolute', left: CX - 440, width: 880, top: capBottom + 24, textAlign: 'center', fontFamily: SMALL, fontWeight: 900, fontSize: g.name.length > 16 ? 42 : 52, color: '#fff', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.name}</div>
      <div style={{ position: 'absolute', left: CX - 440, width: 880, top: capBottom + 92, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 26 }}>
        <div style={{ fontFamily: SMALL, fontWeight: 900, fontSize: 40, color: '#c6d4df', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill' }}>定価</div>
        <div style={{ position: 'relative', fontFamily: BIG, fontSize: 66, color: '#c6d4df', WebkitTextStroke: `9px ${INK}`, paintOrder: 'stroke fill' }}>
          {g.orig}
          <div style={{ position: 'absolute', left: -6, top: '50%', height: 6, width: `calc(${strike}% + 12px)`, background: RED, borderRadius: 3 }} />
        </div>
      </div>
      <Caption text={g.fin} size={long ? 140 : 160} top={capBottom + 170} color={GOLD} delay={18} />
      {long && (
        <div style={{ position: 'absolute', left: 500, width: 430, top: top + 80, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 26 }}>
          {g.review && <Chip size={42} bg={LIME} delay={70}>{g.review}</Chip>}
          {g.year && <Chip size={42} delay={80}>{g.year}年発売</Chip>}
          {g.end && <Chip size={42} bg={GOLD} delay={90}>{endText(g.end)}</Chip>}
          {!g.atLow && g.low && <Chip size={42} delay={100}>過去最安値 {g.low}</Chip>}
        </div>
      )}
      <div style={{ position: 'absolute', left: 40, top: 168, fontFamily: BIG, fontSize: 46, color: '#fff', WebkitTextStroke: `8px ${INK}`, paintOrder: 'stroke fill' }}>{i + 1}/{n}</div>
    </AbsoluteFill>
  );
};

export const Deals: React.FC<DealsProps> = (p) => {
  useFonts(dealsText(p));
  const card = p.long ? LONG_CARD : SHORT_CARD;
  const n = p.games.length;
  const t = n * card;
  return (
    <AbsoluteFill style={{ background: INK }}>
      {p.games.map((g, i) => (
        <Sequence key={g.id} from={i * card} durationInFrames={card}><Card g={g} long={p.long} i={i} n={n} /></Sequence>
      ))}
      {/* 上の見出しは最後までずっと出す。長い版は2本目からチップの場所をあけるため小さく */}
      <Sequence durationInFrames={t}>
        <Caption text={p.title[0]} size={58} top={150} still left={CX - 330} width={660} />
        <Caption text={p.title[1]} size={p.long ? 96 : 116} top={p.long ? 150 + 66 : 150 + 70} color={GOLD} still left={CX - 440} width={880} />
        <div style={{ position: 'absolute', right: 170, top: 176, fontFamily: SMALL, fontWeight: 900, fontSize: 30, color: 'rgba(255,255,255,.8)' }}>{md(p.date)}時点</div>
      </Sequence>
      <Sequence from={t} durationInFrames={END}><EndCard lead={'全部買ったら\nいくら？'} date={md(p.date)} /></Sequence>

      <Bgm />
      {p.games.map((g, i) => (
        <React.Fragment key={g.id}>
          <Sfx name="whoosh" at={i * card} volume={0.25} />
          <Sfx name="don" at={i * card + 8} />
          <Sfx name="pop" at={i * card + 18} volume={0.28} />
          {g.atLow && <Sfx name="stamp" at={i * card + (p.long ? 40 : 30)} volume={0.28} />}
          {p.long && <Sfx name="tick" at={i * card + 70} volume={0.2} />}
        </React.Fragment>
      ))}
      <Sfx name="ding" at={t} volume={0.28} />
      <Sfx name="sparkle" at={t + 14} volume={0.22} />
    </AbsoluteFill>
  );
};
