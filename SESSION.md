# セッション引き継ぎメモ

最終更新: 2026-08-16（GitHub 保存）

## 作業場所

- ローカル: `/Users/qitengyiming/Documents/Grok/work/pile-foundation/`
- ブランチ: `main`
- **GitHub**: https://github.com/qua2psy10-web/grok-work-pilefoundation
  - remote: `origin` → `https://github.com/qua2psy10-web/grok-work-pilefoundation.git`
  - Pages: https://qua2psy10-web.github.io/grok-work-pilefoundation/

## 決定事項

| 項目 | 内容 |
|------|------|
| 技術 | Vanilla HTML + CSS + JS。ビルド・npm・バンドラなし。`file://` で開く |
| 基準 | 平成24年道路橋示方書のみ。H29 部分係数・R7 群杭 μ は混在させない |
| 杭種 | 初版から 6 種: 場所打ちRC、鋼管、PHC、SC、鋼管ソイルセメント、回転杭 |
| UI | タブ固定: 地盤 → 杭仕様 → 配置 → 荷重 → 安定・支持力 → 断面・杭頭 → 比較 → 計算書 |
| pilesoft | 検算相手（oracle）でありソースではない。コードは移植しない。差が出たら H24 メモを正とする |

## 起動

```bash
cd /Users/qitengyiming/Documents/Grok/work/pile-foundation
open index.html
node tests/run-node-checks.cjs
# ブラウザ検算: open tests/calc.test.html
```

## 次候補（対象外のまま）

- X–Y 連成ねじり
- L2 の M-φ・塑性率
- 群杭 μ（R7 の間隔補正は使わない）

## 会話の流れ（要約）

1. 杭基礎を床版ツールと同型の静的 Web で新造する方針を決めた（全文一式、杭種 6、タブ UI）
2. pilesoft は移植せず検算相手にする（Approach C）
3. `feat/h24-pile-foundation` ワークツリーで Task 1–18 を実装（名前空間、参考表、支持力、液状化、バネ、変位法、Chang、断面、杭頭、画面、図、比較、計算書、プリセット）
4. Task 19 で README・SESSION・`tests/calc.test.html` を追加
5. `main` にマージ。参考表上書きとケース／杭の図連動を追加
6. ユーザー作成の `qua2psy10-web/grok-work-pilefoundation` に push
