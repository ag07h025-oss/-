const fail = (e) => {
  console.error(e);
  const s = document.getElementById('start');
  s.textContent = '3D表示を開始できませんでした';
  s.disabled = true;
};
// 3D ライブラリの取得や WebGL の初期化に失敗しても、題字と理由は表示されるようにする
import('./game.js').then((g) => g.boot()).catch(fail);
