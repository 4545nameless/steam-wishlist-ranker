// Google Fonts から、動画で使う字だけを読み込む（日本語の書体は大きいので text= で字を絞る）
// 字幕は極太の Dela Gothic One、小さい注記は Noto Sans JP の 900
import { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';

export const BIG = '"Dela Gothic One", "Noto Sans JP", sans-serif';
export const SMALL = '"Noto Sans JP", sans-serif';

const FIXED = '0123456789０１２３４５６７８９¥%OFF→・/／：:！？!?（）()ー〜…＆&.,+- 時点の価格日本円まで発売年過去最安値と同じは定価steam-wishlist-ranker.pages.dev↑この名前で検索';

const cache = new Map<string, Promise<void>>();
const load = (text: string) => {
  const t = [...new Set([...text, ...FIXED])].join('');
  if (!cache.has(t)) {
    cache.set(t, new Promise<void>((resolve) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=Noto+Sans+JP:wght@900&display=block&text=${encodeURIComponent(t)}`;
      link.onload = () => {
        Promise.all([
          document.fonts.load('100px "Dela Gothic One"', t),
          document.fonts.load('900 100px "Noto Sans JP"', t),
        ]).then(() => resolve(), () => resolve());
      };
      link.onerror = () => resolve();
      document.head.appendChild(link);
    }));
  }
  return cache.get(t)!;
};

// text：この動画に出る文字をすべてつなげたもの
export const useFonts = (text: string) => {
  const [handle] = useState(() => delayRender('書体の読み込み'));
  useEffect(() => {
    load(text).then(() => continueRender(handle));
  }, [handle, text]);
};
