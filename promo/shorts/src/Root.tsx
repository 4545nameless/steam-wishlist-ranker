// 縦長動画（1080×1920・30fps）。中身は capture/deals.mjs が作る week.json
// 値段の動画（A・B・C）は、データがそろっているものだけ出す（セールの終わりで足りない日がある）
import React from 'react';
import { Composition } from 'remotion';
import weekJson from './week.json';
import { Deals, dealsLength, type DealsProps } from './Deals';
import { Pick, pickLength, type PickProps } from './Pick';
import { Tool, toolLength, type ToolProps } from './Tool';
import type { Game } from './parts';

type Week = { date: string } & Record<string, { title?: string[]; games?: Game[]; rounds?: { q: string[]; games: Game[] }[] } | null | string>;
const week = weekJson as unknown as Week;
const S = { fps: 30, width: 1080, height: 1920 };
const get = (id: string) => (typeof week[id] === 'object' ? week[id] : null) as { title?: string[]; games?: Game[]; rounds?: { q: string[]; games: Game[] }[] } | null;

const deals = (id: string, long: boolean, n: number): DealsProps | null => {
  const v = get(id);
  if (!v || !v.games || v.games.length < n) return null;
  const title = id.startsWith('A') ? ['Steam セール中', `安すぎる${n}本`] : v.title!;
  return { kind: id[0] as 'A' | 'B', long, date: week.date, title, games: v.games };
};
const pick = (id: string, long: boolean): PickProps | null => {
  const v = get(id);
  if (!v || !v.rounds || !v.rounds.length || v.rounds.some((r) => r.games.length < 4)) return null;
  return { long, date: week.date, rounds: v.rounds };
};

const list: [string, React.FC<never>, number, object][] = [];
const addDeals = (id: string, long: boolean, n: number) => { const p = deals(id, long, n); if (p) list.push([id, Deals as React.FC<never>, dealsLength(p), p]); };
const addPick = (id: string, long: boolean) => { const p = pick(id, long); if (p) list.push([id, Pick as React.FC<never>, pickLength(p), p]); };
const addTool = (id: string, long: boolean) => { const p: ToolProps = { long, date: week.date }; list.push([id, Tool as React.FC<never>, toolLength(p), p]); };
addDeals('A15', false, 5); addDeals('A45', true, 8); addDeals('B15', false, 5); addDeals('B45', true, 8);
addPick('C15', false); addPick('C45', true);
addTool('D15', false); addTool('D45', true);

export const RemotionRoot: React.FC = () => (
  <>
    {list.map(([id, component, frames, props]) => (
      <Composition key={id} id={id} component={component} durationInFrames={frames} defaultProps={props as never} {...S} />
    ))}
  </>
);
