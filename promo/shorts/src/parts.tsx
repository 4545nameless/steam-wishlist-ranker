// 縦長動画（1080×1920）の共通の部品
// 下の 1/5（y 1520 より下）と右はし 150px は TikTok・リールのボタンや説明文に隠れるので、字を置かない
import React from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { Audio } from '@remotion/media';
import { BIG, SMALL } from './fonts';

export const W = 1080;
export const CX = 465; // 右のボタンをよけた、見た目のまん中
export const INK = '#0b1420';
export const GOLD = '#ffd84a';
export const LIME = '#beee11';
export const SALE_BG = '#4c6b22';
export const RED = '#ff4b4b';
export const SKY = '#66c0f4';
export const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export type Game = { id: string; name: string; orig: string; fin: string; pct: number; atLow: boolean; low: string; review: string; end: string; year: number | null };

export const useSpring = (delay = 0, stiffness = 260, damping = 12) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, stiffness, mass: 0.55 } });
};

// 太い縁取りの字幕。字の色はそのまま、縁は濃い紺
export const Caption: React.FC<{ text: string; size: number; top: number; color?: string; delay?: number; still?: boolean; left?: number; width?: number; stroke?: number }> = ({ text, size, top, color = '#fff', delay = 0, still = false, left = CX - 430, width = 860, stroke }) => {
  const s = useSpring(delay, 320, 11);
  const frame = useCurrentFrame();
  if (!still && frame < delay) return null;
  return (
    <div style={{ position: 'absolute', left, width, top, textAlign: 'center', fontFamily: BIG, fontSize: size, lineHeight: 1.12, color, WebkitTextStroke: `${stroke ?? Math.round(size * 0.16)}px ${INK}`, paintOrder: 'stroke fill', textShadow: `0 ${Math.round(size * 0.07)}px 0 ${INK}`, scale: still ? '1' : String(interpolate(s, [0, 1], [1.5, 1])), opacity: still ? 1 : interpolate(s, [0, 0.25], [0, 1], clamp), whiteSpace: 'pre-line' }}>
      {text}
    </div>
  );
};

// 小さな札（チップ）
export const Chip: React.FC<{ children: React.ReactNode; size?: number; bg?: string; color?: string; rotate?: number; delay?: number }> = ({ children, size = 44, bg = '#fff', color = INK, rotate = 0, delay = 0 }) => {
  const s = useSpring(delay, 300, 12);
  const frame = useCurrentFrame();
  if (frame < delay) return null;
  return (
    <div style={{ fontFamily: SMALL, fontWeight: 900, fontSize: size, color, background: bg, border: `6px solid ${INK}`, borderRadius: 22, boxShadow: `0 8px 0 ${INK}`, padding: `${Math.round(size * 0.18)}px ${Math.round(size * 0.55)}px`, whiteSpace: 'nowrap', rotate: `${rotate}deg`, scale: String(interpolate(s, [0, 1], [0.4, 1])) }}>
      {children}
    </div>
  );
};

// 背景：ゲームの横長の絵をぼかして暗く。なければ Steam っぽい紺のグラデーション
export const Bg: React.FC<{ id?: string }> = ({ id }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(180deg,#1b2838 0%,#0b1420 100%)' }}>
      {id && (
        <Img src={staticFile(`games/${id}_bg.jpg`)} style={{ position: 'absolute', left: -200, top: -100, width: 1480, height: 2120, objectFit: 'cover', filter: 'blur(28px) brightness(0.42) saturate(1.2)', scale: String(1.05 + frame * 0.0008) }} />
      )}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 43% 45%, rgba(0,0,0,0) 30%, rgba(5,10,18,.65) 100%)' }} />
    </AbsoluteFill>
  );
};

// Steam の値引き札（緑の地に黄緑の字）
export const Discount: React.FC<{ pct: number; size?: number; delay?: number }> = ({ pct, size = 120, delay = 0 }) => {
  const s = useSpring(delay, 420, 10);
  const frame = useCurrentFrame();
  if (frame < delay) return null;
  return (
    <div style={{ fontFamily: BIG, fontSize: size, color: LIME, background: SALE_BG, border: `8px solid ${INK}`, borderRadius: 18, padding: `0 ${Math.round(size * 0.22)}px`, lineHeight: 1.25, boxShadow: `0 10px 0 ${INK}`, scale: String(interpolate(s, [0, 1], [2.4, 1])), rotate: '8deg', whiteSpace: 'nowrap' }}>
      -{pct}%
    </div>
  );
};

// 赤いはんこ（押した瞬間に大きく → 小さく）
export const Stamp: React.FC<{ text: string; size?: number; delay?: number; rotate?: number }> = ({ text, size = 76, delay = 0, rotate = -9 }) => {
  const s = useSpring(delay, 380, 11);
  const frame = useCurrentFrame();
  if (frame < delay) return null;
  return (
    <div style={{ fontFamily: BIG, fontSize: size, color: RED, background: '#fff', border: `10px solid ${RED}`, borderRadius: 24, padding: `2px ${Math.round(size * 0.35)}px`, rotate: `${rotate}deg`, scale: String(interpolate(s, [0, 1], [2.8, 1])), opacity: interpolate(s, [0, 0.3], [0, 1], clamp), boxShadow: '0 10px 0 rgba(0,0,0,.35)', whiteSpace: 'nowrap' }}>
      {text}
    </div>
  );
};

// ゲームの縦長の絵（600×900 の比）
export const Capsule: React.FC<{ id: string; w: number; left: number; top: number; rotate?: number; style?: React.CSSProperties }> = ({ id, w, left, top, rotate = 0, style }) => (
  <Img src={staticFile(`games/${id}.jpg`)} style={{ position: 'absolute', left, top, width: w, height: w * 1.5, objectFit: 'cover', borderRadius: 18, border: `8px solid ${INK}`, boxShadow: '0 24px 60px rgba(0,0,0,.6)', rotate: `${rotate}deg`, ...style }} />
);

export const Sfx: React.FC<{ name: string; at: number; volume?: number }> = ({ name, at, volume = 0.3 }) => (
  <Sequence from={at} durationInFrames={60} layout="none">
    <Audio src={staticFile(`audio/${name}.wav`)} volume={volume} />
  </Sequence>
);

export const Bgm: React.FC = () => <Audio src={staticFile('audio/bgm.wav')} volume={0.2} loop />;

// 締め：ウィッシュリストの総額と買う順 → ツールの名前（2.5〜3秒）
export const EndCard: React.FC<{ lead: string; date: string }> = ({ lead, date }) => {
  const frame = useCurrentFrame();
  const s = useSpring(14, 200, 12);
  return (
    <AbsoluteFill>
      <Bg />
      <Caption text={lead} size={84} top={240} still />
      <Caption text={'ウィッシュリストの\n総額と買う順が\nわかる'} size={88} top={480} color={GOLD} delay={8} />
      <div style={{ position: 'absolute', left: CX - 400, width: 800, top: 850, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 26, scale: String(interpolate(s, [0, 1], [0.3, 1])), opacity: interpolate(s, [0, 0.3], [0, 1], clamp) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <Img src={staticFile('logo.svg')} style={{ width: 120, height: 120, rotate: `${Math.sin(frame / 7) * 4}deg` }} />
          <div style={{ fontFamily: BIG, fontSize: 60, lineHeight: 1.05, color: '#fff', WebkitTextStroke: `10px ${INK}`, paintOrder: 'stroke fill' }}>Steam<br />Wishlist Ranker</div>
        </div>
        <Chip size={50} bg={GOLD}>無料・登録なし</Chip>
        {/* TikTok は作品をまとめたアカウント（@4545nameless）でリンクが1つしかないので、名前で探してもらう */}
        <Chip size={44}>↑ この名前で検索</Chip>
        <div style={{ fontFamily: SMALL, fontWeight: 900, fontSize: 34, color: '#fff', WebkitTextStroke: `6px ${INK}`, paintOrder: 'stroke fill' }}>steam-wishlist-ranker.pages.dev</div>
      </div>
      <div style={{ position: 'absolute', left: CX - 400, width: 800, top: 1420, textAlign: 'center', fontFamily: SMALL, fontWeight: 900, fontSize: 26, color: 'rgba(255,255,255,.7)' }}>
        {date}時点の Steam の価格・過去最安値は IsThereAnyDeal より／非公式ツール
      </div>
    </AbsoluteFill>
  );
};

export const md = (date: string) => { const [, m, d] = date.split('-'); return `${Number(m)}/${Number(d)}`; };
