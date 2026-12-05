# 未解決事件アーカイブ — THE COLD CASE ARCHIVE

日本と世界の主要な未解決事件（全24件：日本14件・世界10件）を、公開捜査資料および歴史記録に基づき「事実関係・時系列・遺留品・核心の謎・有力仮説・公式情報提供窓口」の軸で客観的に整理した静的Webサイトです。

- **公開サイト（GitHub Pages）**: https://pg-darksan.github.io/unsolved-cases/
- **スポンサー / 関連アプリ**: [HisatorNotebook](https://hisator-notebook.com/)

## 主な機能

- **事件ファイル一覧＆多軸検索**：キーワード全文検索、地域（日本／世界）、捜査状況（捜査継続中・報奨金対象・公訴時効成立・歴史的未解決）、事件種別、並び替え、考察リスト（ブックマーク）保存
- **詳細ファイルモーダル**：各事件の時系列タイムライン、物的証拠・遺留品、残された核心的な謎、有力仮説、公式情報提供窓口リンク、ブラウザ自動保存の個人考察メモ、URLハッシュ直リンク（`#case=...`）
- **年代別・時系列年表**：1872年〜現在までの事件と法制度の節目（公訴時効廃止・捜査特別報奨金創設など）を横断表示
- **インタラクティブ発生マップ**：純粋SVGによる日本地図（関東・東京エリア拡大枠付き）＆世界地図
- **来客数カウンター**：Abacus Counter API を用いたリアルタイム累計来客数＆本日（JST）来客数表示（同一セッション内重複カウント防止・オフライン時ローカルフォールバック対応）
- **HisatorNotebook PR 広告**：ヘッダーバッジ、ミッドページ特集バナー、詳細ファイル内ガイド、フッターリンク（`pg-darksan.github.io` 共通 UID 広告非表示機能にも対応）
- **テーマ切替**：日中ペーパーモード（ライト）／夜間資料室モード（ダーク）

## 構成

ビルド不要の純粋な HTML / CSS / JavaScript で構成されています。

```text
.
├── .nojekyll
├── favicon.svg
├── index.html
├── assets/
│   ├── hero-archive.jpg
│   ├── hero-archive.webp
│   └── hisator-logo.webp
├── css/
│   └── styles.css
└── js/
    ├── data-japan.js
    ├── data-world.js
    ├── map.js
    ├── counter.js
    ├── ad-manager.js
    └── app.js
```
