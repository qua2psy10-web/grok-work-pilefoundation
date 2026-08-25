# 杭基礎 設計補助ツール（H24 参照）

平成24年道路橋示方書を参照した杭基礎の安定・支持力・変位法・断面の検討補助です。静的 HTML + CSS + JS のみで、ビルドは不要です。

**設計認証ソフトではありません。**

## 場所

```
/Users/qitengyiming/Documents/Grok/work/pile-foundation/
```

GitHub: https://github.com/qua2psy10-web/grok-work-pilefoundation

## 起動

依存パッケージ・ビルドは不要です。

```bash
open index.html
```

Finder で `index.html` をダブルクリックしても同じです（`file://` で動作します）。

公開 URL（GitHub Pages）:

https://qua2psy10-web.github.io/grok-work-pilefoundation/

## 検算

```bash
node tests/run-node-checks.cjs
```

ブラウザでも同じ計算コアを検証できます。`tests/calc.test.html` を開いてください。

## 免責

本ツールは平成24年道路橋示方書を参照した設計補助であり、示方書の全文準拠・設計認証ソフトではない。係数は参考値で画面上書きできる。L2 および一部杭種の断面は簡易または対象外である。正式設計では適用基準の原典、道路管理者の要領、載荷試験・施工管理の適用範囲を確認すること。

## 対象と非対象

- 杭種 6: 場所打ちRC、鋼管杭、PHC、SC、鋼管ソイルセメント、回転杭
- 斜杭は杭軸方向の支持力・バネで評価する。杭ごとの長さ・径・傾斜を上書きできる（杭種は共通）
- L2 は断面力の参考のみ。許容支持力（Ra / Pta）の判定は行わない
- 参照は平成24年道路橋示方書のみ。H29 部分係数および令和7年道示（群杭 μ など）は混在させない

## フォルダ構成

```
pile-foundation/
├── index.html
├── css/styles.css
├── js/
│   ├── app.js            UI・タブ・再計算
│   ├── format.js         数値・OK/NG
│   ├── presets.js        組み込み／localStorage／JSON
│   ├── report.js         計算書
│   ├── tables/           H24 参考表（画面で上書き可）
│   ├── calc/             正規化・支持力・変位法・断面
│   └── draw/             柱状図・配置・断面力
└── tests/
    ├── calc.test.html
    └── run-node-checks.cjs
```
