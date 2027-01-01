# 先陣の号令

古代ローマの将軍となり、戦列の前を馬で駆けて味方を鼓舞する 3D ゲームの試作。
地図アプリとは独立しており、ビルドは不要（Three.js は CDN から読み込む）。

## 動かし方

リポジトリ直下で `npm run dev` を実行し、`/adlocutio/index.html` を開く。

## 構成

- `src/battle.js` 士気・連鎖・採点のルール（描画に依存しない。難易度はここの定数で調整）
- `src/rhythm.js` 太鼓の拍と判定
- `src/shout.js` 雄叫びの文字
- `src/skirmish.js` 突撃後の会戦のルール（描画に依存しない）
- `src/field.js` 会戦の札・選択・目標の表示
- `src/ride.js` 馬の動き
- `src/game.js` 進行とカメラ
- `src/soldiers.js` / `src/rider.js` / `src/world.js` / `src/effects.js` 描画
- `src/audio.js` 効果音の合成
- `src/input.js` / `src/hud.js` 操作と画面表示

史実の出典はタイトル画面の「史実メモと出典」に記載（取得日: 2027年1月1日）。
