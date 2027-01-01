# 先陣の号令

古代ローマの将軍となり、戦列の前を馬で駆けて味方を鼓舞する 3D ゲームの試作。
地図アプリとは独立しており、ビルドは不要（Three.js は CDN から読み込む）。

## 動かし方

リポジトリ直下で `npm run dev` を実行し、`/adlocutio/index.html` を開く。

## 構成

- `src/battle.js` 士気・連鎖・採点のルール（描画に依存しない。難易度はここの定数で調整）
- `src/rhythm.js` 太鼓の拍と判定
- `src/speech.js` 演説のルール / `src/mutters.js` 兵のつぶやきの吹き出し
- `src/trouble.js` 敵の妨害のルール / `src/volley.js` 矢の雨の描画
- `src/shout.js` 雄叫びの文字
- `src/skirmish.js` 会戦のルール。命令、砦と本陣の奪い合い、将の負傷（描画に依存しない）
- `src/field.js` 会戦の札とミニ地図 / `src/forts.js` 砦と本陣の描画
- `src/ride.js` 馬の動き
- `src/game.js` 進行とカメラ
- `src/figures.js` 兵装の 3D 原型。起動時に全方向・全動作のドット絵へ焼く
- `src/pixel.js` 3D をドット絵にする共通処理 / `src/sprites.js` ドット絵の板の描画
- `src/scenery.js` 背景のドット絵 / `src/world.js` 空・地形・陣営・神殿跡
- `src/post.js` HD-2D の仕上げ（ぼかし、光のにじみ、光芒）
- `src/soldiers.js` / `src/rider.js` / `src/effects.js` 隊、将と馬、土煙
- `src/audio.js` 効果音の合成
- `src/input.js` / `src/hud.js` 操作と画面表示

史実の出典はタイトル画面の「史実メモと出典」に記載（取得日: 2027年1月1日）。
