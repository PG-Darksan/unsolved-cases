# 未解決事件アーカイブ — THE COLD CASE ARCHIVE

日本と世界の主要な未解決事件（全24件：日本14件・世界10件）と、全62本の音声・字幕付きHD解説動画を、公開捜査資料および歴史記録に基づき「事実関係・時系列・遺留品・核心の謎・有力仮説・公式情報提供窓口」の軸で客観的に整理した静的Webサイトです。

- **公開サイト（GitHub Pages）**: https://pg-darksan.github.io/unsolved-cases/
- **スポンサー / 関連アプリ**: [HisatorNotebook](https://hisator-notebook.com/)

## 主な機能

- **解説動画アーカイブ（全62本・16:9 HD 1280×720 @ 24fps）**
  - 総合案内（1本）・日本の未解決事件（全14本）・世界の未解決事件（全10本）・遺留品／証拠ファイル（10本）・時代別年表（5本）・制度／歴史的節目（5本）・発生マップエリア解説（5本）・法制度／科学捜査／情報提供ガイド（4本）・状況／種別テーマ特集（8本）の計62本を収録
  - 日本語ナレーション（Edge-TTS）・WebVTT字幕・オリジナル合成BGM・効果音付きMP4（H.264 Main / AAC 128kbps 48kHz ステレオ / `+faststart`）
  - 解説動画シアター（カテゴリ絞り込み・キーワード検索・プレイリスト連続再生）のほか、全24事件の詳細ファイル内インライン再生、事件カード・年表・発生マップ・法制度カードの各所から直接再生可能（クリックまで動画本体を読み込まない遅延読み込み方式）
  - 全動画の末尾（3.8秒）に、アプリ内部画面を見せずアイコンと文面のみで構成した **HisatorNotebook** 広告エンドカードを収録
- **事件ファイル一覧＆多軸検索**：キーワード全文検索、地域（日本／世界）、捜査状況（捜査継続中・報奨金対象・公訴時効成立・歴史的未解決）、事件種別、並び替え、考察リスト（ブックマーク）保存
- **詳細ファイルモーダル**：各事件の解説動画、時系列タイムライン、物的証拠・遺留品（代表10事件は遺留品深掘り動画付き）、残された核心的な謎、有力仮説、公式情報提供窓口リンク、ブラウザ自動保存の個人考察メモ、URLハッシュ直リンク（`#case=...`）
- **年代別・時系列年表**：1872年〜現在までの事件と法制度の節目（公訴時効廃止・捜査特別報奨金創設など）を横断表示（各時代区分・節目・事件に解説動画ボタン搭載）
- **インタラクティブ発生マップ**：純粋SVGによる日本地図（東京エリア拡大枠付き）＆世界地図（エリア別マップ解説動画5本付き）
- **来客数カウンター**：Abacus Counter API を用いたリアルタイム累計来客数＆本日（JST）来客数表示（同一セッション内重複カウント防止・オフライン時ローカルフォールバック対応）
- **HisatorNotebook PR 広告**：フッター直上の簡潔なPR枠および動画末尾エンドカード（`pg-darksan.github.io` 共通 UID 広告非表示機能にも対応）
- **テーマ切替**：日中ペーパーモード（ライト）／夜間資料室モード（ダーク）

## 解説動画の再生成

```bash
node tools/build-scripts.mjs
python3 tools/generate-videos.py --workers 3
```

- `--id case-setagaya` のように個別ID指定、`--skip-existing` で差分生成、`--manifest-only` で `js/data-videos.js` のみ再生成が可能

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
│   ├── hisator-logo.webp
│   └── hisator-logo-hd.png
├── css/
│   └── styles.css
├── js/
│   ├── data-japan.js
│   ├── data-world.js
│   ├── data-videos.js
│   ├── video-ui.js
│   ├── map.js
│   ├── counter.js
│   ├── ad-manager.js
│   └── app.js
├── tools/
│   ├── build-scripts.mjs
│   ├── generate-videos.py
│   ├── video-scripts.json
│   └── video-template.html
└── videos/
    └── *.mp4 / *.jpg / *.vtt (全62本)
```
