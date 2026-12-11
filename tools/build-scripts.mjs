#!/usr/bin/env node
/**
 * Build tools/video-scripts.json (62 documentary explainer videos) directly from
 * js/data-japan.js, js/data-world.js, and verified public institutional facts.
 *
 * Strict content rules:
 *  - Every case fact comes strictly from js/data-japan.js & js/data-world.js (verified public sources).
 *  - Never include real names of private victims (preserving privacy policy).
 *  - Dignified, objective archival documentary tone.
 *  - Final act (added by generate-videos.py) is a HisatorNotebook end-card: icon + text ONLY.
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function loadCases() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  const jpCode = fs.readFileSync(path.join(ROOT, "js/data-japan.js"), "utf8");
  const wdCode = fs.readFileSync(path.join(ROOT, "js/data-world.js"), "utf8");
  vm.runInContext(jpCode, sandbox);
  vm.runInContext(wdCode, sandbox);
  const japan = sandbox.window.UNSOLVED_CASES_JAPAN || [];
  const world = sandbox.window.UNSOLVED_CASES_WORLD || [];
  return { japan, world, all: [...japan, ...world] };
}

function trimText(str, maxLen = 68) {
  const s = String(str || "").replace(/\s+/g, " ").trim();
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + "…";
}

function splitForCaptions(sentence, maxPerLine = 38) {
  const clean = String(sentence || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const parts = clean
    .split(/(?<=。)/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lines = [];
  for (const p of parts) {
    if (p.length <= maxPerLine) {
      lines.push(p);
    } else {
      // Split at Japanese comma if helpful
      const clauses = p.split(/(?<=、)/);
      let buf = "";
      for (const cl of clauses) {
        if ((buf + cl).length > maxPerLine && buf.length >= 14) {
          lines.push(buf.trim());
          buf = cl;
        } else {
          buf += cl;
        }
      }
      if (buf.trim()) lines.push(buf.trim());
    }
  }
  return lines;
}

function toneForStatus(status) {
  if (status === "active") return "active";
  if (status === "expired") return "expired";
  return "historical";
}

function themeForStatus(status) {
  if (status === "active") {
    return { bg1: "#141210", bg2: "#241917", accent: "#D4534E", brass: "#D4B06A", stamp: "#E05252" };
  }
  if (status === "expired") {
    return { bg1: "#141413", bg2: "#22211F", accent: "#A3A3AD", brass: "#C9A55A", stamp: "#A1A1AA" };
  }
  return { bg1: "#111419", bg2: "#1C2430", accent: "#6F9CCF", brass: "#D4B06A", stamp: "#7AA3D1" };
}

function isTokyoCase(c) {
  return c.region === "japan" && c.lat >= 35.56 && c.lat <= 35.84 && c.lng >= 139.24 && c.lng <= 139.96;
}

const BGM_KEYS = ["Dm", "Am", "Em", "Cm"];

function completeSentence(str, maxLen = 58) {
  const s = String(str || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const first = s.split("。")[0].trim();
  if (first.length <= maxLen) return first + "。";
  // Split cleanly on Japanese comma without ellipsis truncation
  const clauses = first.split("、");
  let acc = clauses[0];
  for (let i = 1; i < clauses.length; i++) {
    if ((acc + "、" + clauses[i]).length <= maxLen) {
      acc += "、" + clauses[i];
    } else {
      break;
    }
  }
  return acc.replace(/[、：:]$/, "") + "。";
}

function buildCaseVideo(c, idx) {
  const tlItems = (c.timeline || []).slice(0, 4).map((t) => ({
    date: t.date,
    text: trimText(t.text, 64),
  }));

  const evItems = (c.evidence || []).slice(0, 4).map((ev, i) => ({
    tag: `FILE ${String(i + 1).padStart(2, "0")}`,
    text: trimText(ev, 108),
  }));

  const mysItems = (c.mysteries || []).slice(0, 3).map((m) => trimText(m, 70));

  const introLines = [
    { text: `${c.year}年、${c.location.split("（")[0]}で起きた「${c.title}」。` },
    { text: completeSentence(c.summary, 62) },
  ];

  const rawTl = c.timeline || [];
  const tlLine1 = rawTl[0]
    ? `${rawTl[0].date}、${completeSentence(rawTl[0].text, 56)}`
    : completeSentence(c.overview, 58);
  const tlLine2 =
    rawTl.length >= 2
      ? `${rawTl[rawTl.length - 1].date}には、${completeSentence(rawTl[rawTl.length - 1].text, 56)}`
      : completeSentence(c.statuteNote, 54);

  const evLine1 = c.evidence && c.evidence[0]
    ? completeSentence(c.evidence[0].replace(/^[^：:]+[：:]/, ""), 58)
    : "公開資料には複数の手がかりが記録されています。";
  const evLine2 = c.keywords && c.keywords.length
    ? `主な注目点は「${c.keywords.slice(0, 3).join("」「")}」です。`
    : "物的証拠と目撃証言の整理が続けられています。";

  const mysLine1 = c.mysteries && c.mysteries[0]
    ? completeSentence(c.mysteries[0].replace(/点。?$/, "ことが大きな疑問です。"), 58)
    : "犯人の特定や経緯の解明には至っていません。";
  const mysLine2 = c.reward && c.rewardText
    ? `${c.statuteNote}。${c.rewardText}の対象です。`
    : `${c.statuteNote}。`;

  const outroPoint3 = c.officialLinks && c.officialLinks.length
    ? "警察庁・関係機関の公式窓口で公開情報を確認可能"
    : "公的公開資料と歴史報道記録をもとに事実を整理";

  const outroLine = c.status === "active"
    ? `${c.title}は現在も未解決です。公的窓口と事実の記録を風化させないことが大切です。`
    : `${c.title}は公的資料に基づく記録として今も検証が続けられています。`;

  return {
    id: `case-${c.id}`,
    group: c.region === "japan" ? "japan" : "world",
    section: "case",
    targetId: c.id,
    caseId: c.id,
    categoryLabel: c.region === "japan" ? "日本の事件" : "世界の事件",
    code: c.code,
    title: c.title,
    posterHeadline: c.title,
    posterSub: `${c.year}年 · ${c.location.split("（")[0]} · ${c.statusLabel}`,
    summary: c.summary,
    topics: [c.code, `${c.year}年`, c.statusLabel, ...(c.keywords || []).slice(0, 2)],
    bgmKey: BGM_KEYS[idx % BGM_KEYS.length],
    theme: themeForStatus(c.status),
    intro: {
      hudLabel: "事件概要",
      lines: introLines,
      visual: {
        kind: "case-map",
        caseData: {
          id: c.id,
          code: c.code,
          title: c.title,
          officialTitle: c.officialTitle,
          year: c.year,
          dateDisplay: c.dateDisplay,
          location: c.location,
          country: c.country,
          region: c.region,
          lat: c.lat,
          lng: c.lng,
          inTokyo: isTokyoCase(c),
          status: c.status,
          statusLabel: c.statusLabel,
          categoryLabel: c.categoryLabel,
          statuteNote: c.statuteNote,
          reward: c.reward,
          rewardText: c.rewardText,
          keywords: (c.keywords || []).slice(0, 3),
        },
      },
    },
    insights: [
      {
        hudLabel: "時系列",
        lines: [{ text: tlLine1 }, { text: tlLine2 }],
        visual: {
          kind: "timeline",
          heading: `${c.title} — 時系列タイムライン`,
          badge: `${c.code} // CHRONOLOGY`,
          status: c.status,
          items: tlItems,
        },
      },
      {
        hudLabel: "遺留品・証拠",
        lines: [{ text: evLine1 }, { text: evLine2 }],
        visual: {
          kind: "evidence",
          heading: "主な遺留品・物的証拠・公開情報",
          badge: `${c.code} // EVIDENCE`,
          status: c.status,
          keywords: (c.keywords || []).slice(0, 4),
          items: evItems,
        },
      },
      {
        hudLabel: "核心の謎",
        lines: [{ text: mysLine1 }, { text: mysLine2 }],
        visual: {
          kind: "mysteries",
          heading: "残された核心の謎と現在の状況",
          badge: `${c.code} // UNRESOLVED POINTS`,
          items: mysItems,
          statusBox: {
            status: c.status,
            statusLabel: c.statusLabel,
            statuteNote: c.statuteNote,
            reward: c.reward,
            rewardText: c.rewardText,
            hasOfficialLinks: Boolean(c.officialLinks && c.officialLinks.length),
          },
        },
      },
    ],
    outro: {
      hudLabel: "まとめ",
      headline: `${c.title} の要点`,
      points: [
        `発生：${c.dateDisplay}（${c.location.split("（")[0]}）`,
        `状況：${c.statusLabel} ／ ${trimText(c.statuteNote, 40)}`,
        outroPoint3,
      ],
      footerNote: "2026年12月時点の公開情報に基づく整理",
      lines: [{ text: outroLine }],
    },
  };
}

function buildClueSpotlights(allById) {
  const specs = [
    {
      id: "clue-setagaya-items",
      caseId: "setagaya",
      title: "世田谷事件の遺留品ファイル — 衣服・靴・香水とDNA",
      clueTitle: "現場に残された多数の遺留品",
      summary: "ユニクロ製ジャンパー、全国130着のトレーナー、韓国製スニーカー、フランス製香水、A型の血液・DNA型など警視庁公開の遺留品を整理。",
      tags: ["A型・DNA型", "全国130着トレーナー", "27.5cmスニーカー", "ドラッカーノワール"],
      introLines: [
        { text: "世田谷一家殺害事件では、犯人の血液型A型・DNA型と多数の遺留品が残されています。" },
        { text: "警視庁が公開している主な遺留品の特徴を整理します。" },
      ],
      evidenceItems: [
        { tag: "CLOTHING", text: "ユニクロ製の黒いジャンパー（Lサイズ）と、全国で130着販売されたラグラン袖トレーナー（Lサイズ）。" },
        { tag: "FOOTWEAR", text: "運動靴は韓国製スラセンジャー（日本サイズ27.5cm）とされる。" },
        { tag: "SCENT & WEAPON", text: "凶器は柳刃包丁「関孫六 銀寿」。黒いハンカチ2枚には香水「ドラッカーノワール」が付着。" },
        { tag: "FORENSICS", text: "犯行時に手にけがをしており、A型の血液とDNA型が検出されている。" },
      ],
      insight1Lines: [
        { text: "現場には黒ジャンパーや全国130着のトレーナー、灰色帽子やヒップバッグが残されました。" },
        { text: "運動靴は韓国製27.5cm、ハンカチにはフランス製香水「ドラッカーノワール」が付着していました。" },
      ],
      mysteryItems: [
        "DNA型や多数の遺留品が残るにもかかわらず、犯人の特定に至っていない点。",
        "犯行後すぐに立ち去らず、パソコン操作やアイスを食べた跡を残した理由。",
      ],
      insight2Lines: [
        { text: "これほど具体的な遺留品とDNA型がありながら、25年以上犯人が特定されていません。" },
        { text: "公訴時効は廃止されており、警視庁成城署の特別捜査本部が情報提供を求めています。" },
      ],
      outroLine: "衣服や靴の記憶など、ささいな情報でも警視庁の公式窓口へ寄せることができます。",
    },
    {
      id: "clue-sanokuen-bike",
      caseId: "sanokuen",
      title: "三億円事件の遺留品124点 — 偽白バイと消えた500円札",
      clueTitle: "124点の遺留品と追跡できなかった紙幣",
      summary: "ヤマハ350R1を改造した偽白バイ、乗り捨てられた輸送車とカローラ、記番号を控えた500円札2,000枚の謎を解説。",
      tags: ["偽白バイ改造車", "遺留品124点", "500円札2,000枚", "モンタージュ破棄"],
      introLines: [
        { text: "1968年の三億円事件では、124点もの遺留品と複数の車両が残されました。" },
        { text: "それでも犯人特定に至らなかった物証の要点を振り返ります。" },
      ],
      evidenceItems: [
        { tag: "MOTORBIKE", text: "現場に残された偽白バイは、ヤマハ スポーツ350R1を白く塗り、灯火とメガホンを取り付けた物。" },
        { tag: "VEHICLES", text: "現金輸送車は国分寺市内で発見。翌年4月に小金井市の団地で濃紺のカローラと空のケース3個が見つかる。" },
        { tag: "BANKNOTES", text: "記番号を控えていた500円札2,000枚は、事件後1枚も見つかっていない。" },
        { tag: "PORTRAIT", text: "広く配られたモンタージュ写真は実在の別人の顔写真から作られ、1974年に破棄された。" },
      ],
      insight1Lines: [
        { text: "偽白バイは市販のヤマハ350R1を白く塗装し、赤色灯に見せかけた灯火を付けた物でした。" },
        { text: "一方で記番号を控えた500円札2,000枚は、その後1枚も発見されていません。" },
      ],
      mysteryItems: [
        "124点の遺留品と乗り捨て車両がありながら、犯人に結び付かなかった点。",
        "奪われた約2億9,430万円の紙幣がどのように処分または隠匿されたのか。",
      ],
      insight2Lines: [
        { text: "延べ約17万人の捜査員が投入されましたが、1975年に窃盗罪の公訴時効を迎えました。" },
        { text: "モンタージュ写真の破棄など、捜査の難航も記録に残っています。" },
      ],
      outroLine: "多数の物証と消えた紙幣の対比が、三億円事件の象徴的な謎として残っています。",
    },
    {
      id: "clue-glico-letters",
      caseId: "glico-morinaga",
      title: "グリコ・森永事件の証拠 — 挑戦状・録音テープ・キツネ目の男",
      clueTitle: "「かい人21面相」が残した挑戦状と音声",
      summary: "報道機関への挑戦状、女性と子どもの声の録音テープ、取引の場に現れた「キツネ目の男」と「ビデオの男」を整理。",
      tags: ["かい人21面相", "録音テープ", "キツネ目の男", "ビデオの男"],
      introLines: [
        { text: "グリコ・森永事件では、犯人側が挑戦状や録音テープなど多くの痕跡を残しました。" },
        { text: "警察が公開した主要な証拠と人物像を確認します。" },
      ],
      evidenceItems: [
        { tag: "LETTERS", text: "1984年4月から報道機関や食品企業に「かい人21面相」名義の挑戦状・脅迫状が多数届く。" },
        { tag: "AUDIO TAPE", text: "現金受け渡しの指示には、女性と子どもの声を吹き込んだ録音テープが使われた。" },
        { tag: "WITNESS", text: "丸大食品やハウス食品の取引の場に現れた「キツネ目の男」の似顔絵が公開。" },
        { tag: "CAMERA", text: "コンビニの防犯カメラに映った「ビデオの男」の映像も警察が公開した。" },
      ],
      insight1Lines: [
        { text: "犯人は報道機関に多数の挑戦状を送り、取引の指示には女性と子どもの録音テープを使いました。" },
        { text: "さらに受け渡しの場に現れたキツネ目の男や、防犯カメラのビデオの男も公開されました。" },
      ],
      mysteryItems: [
        "1年5か月にわたり脅迫を続けながら、現金を一度も受け取らず終結宣言を出した理由。",
        "キツネ目の男、ビデオの男、録音テープの声の主がいずれも特定されていない点。",
      ],
      insight2Lines: [
        { text: "青酸入り菓子を店頭に置きながら、犯人は一度も現金を受け取らず1985年8月に姿を消しました。" },
        { text: "2000年2月に一連の事件すべてが公訴時効を迎えています。" },
      ],
      outroLine: "声・映像・文章が残されながら正体が不明なまま時効を迎えた異例の広域事件でした。",
    },
    {
      id: "clue-zodiac-ciphers",
      caseId: "zodiac",
      title: "ゾディアック事件の4つの暗号 — Z408・Z340解読と未解読Z13",
      clueTitle: "51年越しに解読された暗号「Z340」",
      summary: "サンフランシスコ・クロニクル紙などに届いた4つの暗号文と血の付いたシャツ片、2020年のZ340解読の経緯を解説。",
      tags: ["Z408解読済み", "Z340・2020年解読", "Z13未解読", "血の付いたシャツ片"],
      introLines: [
        { text: "ゾディアック事件を象徴するのが、新聞社に送り付けられた4つの暗号文です。" },
        { text: "51年後の解読と、なお残る未解読暗号の現状を整理します。" },
      ],
      evidenceItems: [
        { tag: "Z408 (1969)", text: "新聞3紙に分けて届いた最初の暗号文。同年8月に高校教師の夫妻が解読に成功。" },
        { tag: "Z340 (2020)", text: "1969年11月送付の難関暗号。2020年12月に民間3人チームが解読し、FBIも確認。" },
        { tag: "Z13 / Z32", text: "13文字のZ13と32文字のZ32は未解読。Z13は短すぎて名前の特定に結び付いていない。" },
        { tag: "PHYSICAL", text: "タクシー運転手の血の付いたシャツ片、目撃証言の似顔絵、2002年報道の切手の部分DNA型。" },
      ],
      insight1Lines: [
        { text: "1969年のZ408は高校教師夫妻が解読し、難関だったZ340も2020年に民間チームが解読しました。" },
        { text: "FBIも解読結果を確認しましたが、文中に犯人の名前は含まれていませんでした。" },
      ],
      mysteryItems: [
        "13文字の暗号Z13は文字列が短すぎて、一意に名前を特定できない点。",
        "1969年10月のタクシー運転手射殺後、確認された殺害が止まった理由。",
      ],
      insight2Lines: [
        { text: "残るZ13は13文字と極端に短く、犯人名の特定には至っていません。" },
        { text: "カリフォルニア州では殺人罪に時効がなく、FBIと地元警察は今も未解決としています。" },
      ],
      outroLine: "計算機解析で半世紀前の暗号は解けましたが、犯人の正体は依然として不明です。",
    },
    {
      id: "clue-cooper-tie",
      caseId: "db-cooper",
      title: "D.B.クーパー事件の物証 — ネクタイとコロンビア川岸の5,800ドル",
      clueTitle: "機内のネクタイと9年後に見つかった身代金",
      summary: "ボーイング727機内に残されたJ.C.ペニーのネクタイと、1980年に川岸で発見された記番号一致の20ドル札束を解説。",
      tags: ["J.C.ペニーのネクタイ", "5,800ドル発見", "記番号一致", "微粒子解析"],
      introLines: [
        { text: "1971年のD.B.クーパー事件では、数少ない物証が機内と川岸から見つかっています。" },
        { text: "ネクタイと9年後に発見された札束が示す事実を整理します。" },
      ],
      evidenceItems: [
        { tag: "NECKTIE", text: "機内に残されたJ.C.ペニーのネクタイから後にDNAが採取された。" },
        { tag: "PARTICLES", text: "民間の研究グループがネクタイから金属などの微粒子を見つけたと発表している。" },
        { tag: "RANSOM CASH", text: "1980年、コロンビア川の岸で少年が腐った札束5,800ドルを発見。記番号が身代金と一致。" },
        { tag: "UNRECOVERED", text: "渡された20万ドルのうち、残りの20ドル札は1枚も見つかっていない。" },
      ],
      insight1Lines: [
        { text: "機内に残されたJ.C.ペニーのネクタイからは、後にDNAが採取されました。" },
        { text: "さらに1980年、コロンビア川の岸で身代金と記番号が一致する5,800ドルが見つかりました。" },
      ],
      mysteryItems: [
        "身代金20万ドルのうち、なぜ5,800ドル分だけが川岸で見つかり残りが流通していないのか。",
        "雨の夜に背広姿で降下して生き延びられたのか（FBIは生存できなかった可能性を指摘）。",
      ],
      insight2Lines: [
        { text: "残る19万ドル以上は一度も使われた形跡がなく、川岸への漂着経緯も謎のままです。" },
        { text: "FBIは800人以上を調べた後、2016年に捜査資源の振り向けを終えました。" },
      ],
      outroLine: "ネクタイと川岸の札束という2つの物証が、半世紀を経た今も検証の起点となっています。",
    },
    {
      id: "clue-gardner-frames",
      caseId: "gardner-museum",
      title: "ガードナー美術館の「空の額縁」— 消えた13点と81分の動線",
      clueTitle: "今も壁に掛かる空の額縁とモーション記録",
      summary: "フェルメール『合奏』や額から切り取られたレンブラント2点、館内モーションセンサーの記録、最大1,000万ドルの懸賞金を解説。",
      tags: ["空の額縁", "モーションセンサー", "フェルメール・レンブラント", "懸賞金1,000万ドル"],
      introLines: [
        { text: "1990年のガードナー美術館盗難事件では、13点の美術品が81分で持ち去られました。" },
        { text: "館内に残された記録と空の額縁が伝える事実を見ていきます。" },
      ],
      evidenceItems: [
        { tag: "SENSORS", text: "館内のモーションセンサーが、午前1時24分から2時45分までの犯人の動きを記録していた。" },
        { tag: "EMPTY FRAMES", text: "2階ダッチルームのレンブラント2点は額から切り取られ、空の額縁が今も壁に掛かっている。" },
        { tag: "13 WORKS", text: "フェルメール『合奏』のほか、ドガ5点、マネ、鷲の旗竿飾りなど計13点が被害。" },
        { tag: "FBI 2013", text: "FBIは犯罪組織の一員による犯行とし、フィラデルフィアで売りに出されたと発表した。" },
      ],
      insight1Lines: [
        { text: "2階ダッチルームのレンブラント2点は額から切り取られ、空の額縁が今も展示されています。" },
        { text: "館内のモーションセンサーには、81分間にわたる2人組の移動経路が記録されていました。" },
      ],
      mysteryItems: [
        "名画に加えて旗竿の飾りまで選んだ、13点の選択基準がはっきりしない点。",
        "犯罪組織の関与が指摘されながら、36年たっても1点も戻っていない点。",
      ],
      insight2Lines: [
        { text: "窃盗の時効は過ぎていますが、美術館は作品返還につながる情報に最大1,000万ドルを懸けています。" },
        { text: "2018年には懸賞金の期限が撤廃され、現在も回収に向けた取り組みが続いています。" },
      ],
      outroLine: "壁に残された空の額縁は、作品の帰還を待ち続ける象徴となっています。",
    },
    {
      id: "clue-dyatlov-tent",
      caseId: "dyatlov-pass",
      title: "ディアトロフ峠の物証 — 内側から切られたテントと雪上の足跡",
      clueTitle: "靴を残して脱出したテントと科学的再検証",
      summary: "内側から切り裂かれたテント、薄着の足跡、渓谷遺体の骨折、2020年ロシア検察と2021年スイス研究者の板状雪崩説を整理。",
      tags: ["内側から切られたテント", "裸足・靴下の足跡", "骨折と放射性物質", "板状雪崩論文"],
      introLines: [
        { text: "1959年のディアトロフ峠事件で最大の焦点となったのが、内側から切られたテントです。" },
        { text: "現場の痕跡と2020年代の科学的検証のポイントを整理します。" },
      ],
      evidenceItems: [
        { tag: "TENT", text: "ホラート・シャフイル山の斜面に張られたテントは内側から切られ、靴や装備の多くが残っていた。" },
        { tag: "FOOTPRINTS", text: "テントから森へ向かう足跡は、靴下や片方の靴、裸足で歩いたものだった。" },
        { tag: "INJURIES", text: "6人は低体温症、渓谷の3人には頭や胸の致命的な骨折。一部衣服から放射性物質も検出。" },
        { tag: "2020–2021", text: "ロシア検察は雪崩と低体温症と発表。スイスEPFL・ETHの研究者も遅れた板状雪崩の論文を公表。" },
      ],
      insight1Lines: [
        { text: "テントは内側から切られ、靴や防寒具を残したまま氷点下25度以下の雪中へ出た足跡が残りました。" },
        { text: "渓谷で見つかった3人には致命的な骨折があり、一部の衣服から放射性物質も検出されました。" },
      ],
      mysteryItems: [
        "経験豊富な登山隊がなぜ防寒具を身につけずテントを切って避難したのか。",
        "当時の捜索で雪崩の痕跡が明確でなかった理由（遅れて起きた小さな板状雪崩で説明する研究もある）。",
      ],
      insight2Lines: [
        { text: "2020年のロシア検察と2021年のスイスの論文は、遅れて発生した板状雪崩による説明を示しました。" },
        { text: "一方で、すべての疑問が解消されたかについては異論も残っています。" },
      ],
      outroLine: "現場の物証と現代の雪氷力学の検証を並べて見ることが、この事件の理解の鍵になります。",
    },
    {
      id: "clue-hinterkaifeck-tracks",
      caseId: "hinterkaifeck",
      title: "ヒンターカイフェックの痕跡 — 雪上の片道足跡と屋根裏の窪み",
      clueTitle: "事件前後の不可解な生活痕跡",
      summary: "森から家へ向かうだけの足跡、屋根裏に人が横になれる窪み、犯行後に家畜の世話が続けられた跡と残された金貨を整理。",
      tags: ["片道の足跡", "屋根裏の窪み", "犯行後の家畜世話", "残された金貨"],
      introLines: [
        { text: "1922年ドイツのヒンターカイフェック事件では、事件の前後に異様な痕跡が残りました。" },
        { text: "孤立した農場で確認された具体的な証拠を振り返ります。" },
      ],
      evidenceItems: [
        { tag: "SNOW TRACKS", text: "事件直前の3月30日頃、雪の上に家へ向かうだけで戻る跡のない足跡が見つかった。" },
        { tag: "ATTIC", text: "機械小屋の上の屋根裏に人が横になれる窪みがあり、事件前には屋根裏の物音や鍵の紛失もあった。" },
        { tag: "AFTERWARDS", text: "6人殺害後の4月1日〜4日も、家畜に餌と水が与えられ、乳搾りや煙突の煙が確認された。" },
        { tag: "MONEY LEFT", text: "家の中にはまとまった額の金貨・銀貨が手つかずで残っていた。" },
      ],
      insight1Lines: [
        { text: "事件前には家へ向かうだけの雪の足跡や屋根裏の物音があり、実際に屋根裏に窪みが見つかりました。" },
        { text: "さらに犯行後も数日間、家畜の世話や食事が行われ、煙突から煙が上がっていたとされます。" },
      ],
      mysteryItems: [
        "犯人が事件前から農場に潜み、犯行後も数日間とどまったのかという点。",
        "金貨や銀貨が残されていたことから、金品目的とは断定できない動機の謎。",
      ],
      insight2Lines: [
        { text: "屋内には金貨や銀貨が残されており、強盗目的だけでは説明し切れない謎が残りました。" },
        { text: "凶器の農具マトックは翌年の取り壊し時に見つかりましたが、犯人は特定されていません。" },
      ],
      outroLine: "事件前の前兆と犯行後の滞在痕が、100年以上語り継がれる最大の要因となっています。",
    },
    {
      id: "clue-isdal-aliases",
      caseId: "isdal-woman",
      title: "イスダルの女の所持品 — 8つの偽名・消されたラベル・同位体分析",
      clueTitle: "徹底して身元を隠した遺留品と2017年再分析",
      summary: "識別表示をすべて取り除いた衣服、8つの偽名と偽造旅券、解読された暗号メモ、歯の同位体分析が示した出身地域を整理。",
      tags: ["8つの偽名", "ラベル除去", "暗号メモ解読", "歯の同位体分析"],
      introLines: [
        { text: "1970年ノルウェーで見つかったイスダルの女は、所持品から身元の手がかりが消されていました。" },
        { text: "スーツケースの記録と近年の科学分析が明かした事実を整理します。" },
      ],
      evidenceItems: [
        { tag: "NO LABELS", text: "衣服・靴・バッグの識別表示と薬のラベルがすべて取り除かれていた。" },
        { tag: "8 ALIASES", text: "ベルゲン駅のスーツケース等から、少なくとも8つの偽名と偽造旅券での移動が判明。" },
        { tag: "CODED MEMO", text: "メモ帳の暗号は、欧州とノルウェー国内で訪れた日付と場所の記録と解読された。" },
        { tag: "ISOTOPE 2017", text: "歯の同位体分析で、1930年頃に独ニュルンベルク周辺で生まれ仏独国境付近へ移ったと推定。" },
      ],
      insight1Lines: [
        { text: "衣服や薬のラベルはすべて外され、スーツケースから少なくとも8つの偽名と偽造旅券が判明しました。" },
        { text: "メモ帳の記号は移動の日時と場所を示しており、首の打撲跡なども確認されました。" },
      ],
      mysteryItems: [
        "警察は自殺と結論づけたが、首の打撲や徹底した偽名の使用から他殺や諜報活動の議論が残る点。",
        "2017〜18年の同位体分析と国際報道後も、親族や本名が判明していない点。",
      ],
      insight2Lines: [
        { text: "2017年の歯の同位体分析により、ドイツ南部で生まれ子ども時代に移動した可能性が示されました。" },
        { text: "しかし半世紀以上が過ぎた今も、本名と死の真相は判明していません。" },
      ],
      outroLine: "同位体分析が手がかりを広げた一方、偽名と死因の謎は今も未解決のままです。",
    },
    {
      id: "clue-jonbenet-note",
      caseId: "jonbenet",
      title: "ジョンベネ事件の物証 — 2ページ半の要求書と一致しないDNA",
      clueTitle: "家のメモ帳で書かれた要求書と2008年DNA鑑定",
      summary: "自宅のメモ帳とペンで書かれた11万8,000ドルの身代金要求書、初動保全の不備、家族と一致しないDNA鑑定の経緯を整理。",
      tags: ["2ページ半の要求書", "11万8,000ドル", "家族外DNA", "2025年新鑑定"],
      introLines: [
        { text: "1996年のジョンベネ・ラムジー殺害事件では、異例の身代金要求書とDNAが核心です。" },
        { text: "確認されている物証と、捜査の節目となった鑑定結果を整理します。" },
      ],
      evidenceItems: [
        { tag: "RANSOM NOTE", text: "自宅にあったメモ帳とペンで書かれた2ページ半の手書き要求書。要求額は11万8,000ドル。" },
        { tag: "SCENE ISSUE", text: "通報後、友人や牧師らも家に入り、初動の現場保全が損なわれた。" },
        { tag: "DNA 2008", text: "衣類から家族と一致しないDNAを検出。2008年7月に検事局が家族を容疑から外した。" },
        { tag: "UPDATE 2025", text: "2025年12月、ボルダー市警が新たな証拠を集めて鑑定したと発表（内容は非公開）。" },
      ],
      insight1Lines: [
        { text: "階段で見つかった2ページ半の要求書は家のメモ帳で書かれ、額は父の前年ボーナスとほぼ同額でした。" },
        { text: "一方、衣類からは家族と一致しないDNAが検出され、2008年に検事局が家族の潔白を公表しました。" },
      ],
      mysteryItems: [
        "誘拐を装いながら自宅のメモ帳で長い要求書を書き、地下室に遺体を残した経緯。",
        "初動で失われた現場証拠と、データベースに一致しないDNAの主の正体。",
      ],
      insight2Lines: [
        { text: "家族と一致しないDNAの主はデータベース上で見つかっておらず、侵入者説を含め検証が続きます。" },
        { text: "ボルダー市警はCBI・FBIと協力し、2025年末にも新たな鑑定を実施したと発表しました。" },
      ],
      outroLine: "長い要求書と未知のDNAという物証の解明が、現在も続く捜査の焦点です。",
    },
  ];

  return specs.map((sp, i) => {
    const c = allById[sp.caseId];
    return {
      id: sp.id,
      group: "clues",
      section: "clue",
      targetId: sp.caseId,
      caseId: sp.caseId,
      categoryLabel: "遺留品・証拠",
      code: `${c.code}-EV`,
      title: sp.title,
      posterHeadline: sp.clueTitle,
      posterSub: `${c.title}（${c.year}年）の物証フォーカス`,
      summary: sp.summary,
      topics: ["遺留品・証拠", c.title, ...sp.tags.slice(0, 2)],
      bgmKey: BGM_KEYS[(i + 1) % BGM_KEYS.length],
      theme: { bg1: "#151310", bg2: "#262018", accent: "#D4B06A", brass: "#E0BC74", stamp: "#D4534E" },
      intro: {
        hudLabel: "証拠ファイル",
        lines: sp.introLines,
        visual: {
          kind: "clue-cover",
          caseCode: c.code,
          caseTitle: c.title,
          year: c.year,
          location: c.location,
          status: c.status,
          statusLabel: c.statusLabel,
          clueTitle: sp.clueTitle,
          tags: sp.tags,
        },
      },
      insights: [
        {
          hudLabel: "物証リスト",
          lines: sp.insight1Lines,
          visual: {
            kind: "evidence",
            heading: `${c.title} — 確認された物的証拠`,
            badge: `${c.code} // EVIDENCE EXHIBIT`,
            status: c.status,
            keywords: sp.tags,
            items: sp.evidenceItems,
          },
        },
        {
          hudLabel: "残る謎",
          lines: sp.insight2Lines,
          visual: {
            kind: "mysteries",
            heading: "物証が突きつける疑問と現在地",
            badge: `${c.code} // KEY QUESTIONS`,
            items: sp.mysteryItems,
            statusBox: {
              status: c.status,
              statusLabel: c.statusLabel,
              statuteNote: c.statuteNote,
              reward: c.reward,
              rewardText: c.rewardText,
              hasOfficialLinks: Boolean(c.officialLinks && c.officialLinks.length),
            },
          },
        },
      ],
      outro: {
        hudLabel: "まとめ",
        headline: `${c.title} — 物証の要点`,
        points: [
          `対象ファイル：${c.code} ${c.title}（${c.year}年）`,
          `主要キーワード：${sp.tags.slice(0, 3).join(" / ")}`,
          `法的状況：${trimText(c.statuteNote, 42)}`,
        ],
        footerNote: "詳細ファイル内で時系列と公式リンクも確認できます",
        lines: [{ text: sp.outroLine }],
      },
    };
  });
}

function buildEraVideos(allCases) {
  const eras = [
    {
      key: "prewar",
      label: "19世紀末〜戦前（1872–1944）",
      short: "1872–1944",
      summary: "メアリー・セレスト号、切り裂きジャック、ヒンターカイフェックなど、近代科学捜査以前の3大歴史的未解決事件を俯瞰。",
      introLines: [
        { text: "1872年から1944年、19世紀末から戦前の歴史的未解決事件を振り返ります。" },
        { text: "大西洋、ロンドン、ドイツ農村で起きた3つの象徴的な事案を収録しています。" },
      ],
      outroLine: "写真やDNA鑑定がなかった時代の記録は、公文書と現代の検証手法で読み解かれています。",
    },
    {
      key: "showa-postwar",
      label: "戦後〜高度成長期（1945–1975）",
      short: "1945–1975",
      summary: "ブラック・ダリア、下山事件、ディアトロフ峠、三億円事件、ゾディアック、イスダルの女、D.B.クーパーの7事件を時系列で整理。",
      introLines: [
        { text: "1945年から1975年、戦後から高度成長期にかけては日米欧で著名な事件が相次ぎました。" },
        { text: "下山事件、三億円事件、ゾディアックなど全7件の流れを整理します。" },
      ],
      outroLine: "占領期や冷戦期の社会背景とともに、暗号解読や同位体分析など現代の再検証も進んでいます。",
    },
    {
      key: "showa-late",
      label: "昭和後期〜1980年代（1976–1989）",
      short: "1976–1989",
      summary: "グリコ・森永事件、パラコート連続毒殺事件、朝日新聞阪神支局襲撃事件（赤報隊）の3件の広域・社会震撼事件を解説。",
      introLines: [
        { text: "1980年代の日本では、社会全体を揺るがした3つの広域未解決事件が起きました。" },
        { text: "グリコ・森永、パラコート連続毒殺、朝日新聞阪神支局襲撃を振り返ります。" },
      ],
      outroLine: "これら昭和後期の3事件はいずれも公訴時効が成立し、当時の報道・捜査記録が残されています。",
    },
    {
      key: "heisei-early",
      label: "1990年代・平成前期（1990–1999）",
      short: "1990–1999",
      summary: "ガードナー美術館、井の頭公園、長官狙撃、八王子スーパー、柴又、ジョンベネ、旧群馬町の7件。2010年時効廃止の境目となった時代。",
      introLines: [
        { text: "1990年代は、2010年の公訴時効廃止の境目となった重要な時代です。" },
        { text: "井の頭・長官狙撃は時効成立、八王子・柴又・旧群馬町は時効廃止で捜査が続きます。" },
      ],
      outroLine: "1995年を境に時効の有無が分かれた点が、1990年代の未解決事件を読み解く鍵になります。",
    },
    {
      key: "heisei-mid",
      label: "2000年代〜現在（2000–）",
      short: "2000–現在",
      summary: "世田谷一家殺害、室蘭女子高生失踪、熊取町小4女児行方不明、京都精華大学学生殺害の4件。いずれも現在も捜査継続中。",
      introLines: [
        { text: "2000年代以降の日本の収録4事件は、いずれも現在も捜査が続いています。" },
        { text: "世田谷、室蘭、熊取町、京都精華大の4件で、今なお情報提供が求められています。" },
      ],
      outroLine: "時効のない捜査のもと、警察庁の報奨金制度や各都道府県警の窓口で情報が受け付けられています。",
    },
  ];

  return eras.map((era, i) => {
    const cases = allCases.filter((c) => c.era === era.key).sort((a, b) => a.year - b.year);
    const half = Math.ceil(cases.length / 2);
    const firstGroup = cases.slice(0, Math.min(4, cases.length));
    const tlItems = cases.slice(0, 5).map((c) => ({
      date: `${c.year}年`,
      text: `${c.title}（${c.country}・${c.statusLabel}）`,
    }));

    const lineA = firstGroup.map((c) => `${c.year}年の${c.title}`).slice(0, 2).join("、") + "などが発生しました。";
    const lineB = cases.length > 2
      ? `さらに${cases.slice(2, 4).map((c) => c.title).join("、")}へと続きます。`
      : `いずれも${cases.map((c) => c.statusLabel).join("・")}として記録されています。`;

    const activeCnt = cases.filter((c) => c.status === "active").length;
    const expiredCnt = cases.filter((c) => c.status === "expired").length;
    const histCnt = cases.filter((c) => c.status === "historical").length;

    return {
      id: `era-${era.key}`,
      group: "eras",
      section: "timeline",
      targetId: `era-${era.key}`,
      categoryLabel: "時代別年表",
      code: `ERA-0${i + 1}`,
      title: `時代ファイル：${era.label}`,
      posterHeadline: era.label,
      posterSub: `収録 ${cases.length} 事件の時系列アーカイブ`,
      summary: era.summary,
      topics: ["年代別年表", era.short, `全${cases.length}件`],
      bgmKey: BGM_KEYS[i % BGM_KEYS.length],
      theme: { bg1: "#131312", bg2: "#221F1A", accent: "#C9A55A", brass: "#D4B06A", stamp: "#D4534E" },
      intro: {
        hudLabel: "時代概観",
        lines: era.introLines,
        visual: {
          kind: "dossier-cover",
          kicker: `CHRONOLOGY // ERA 0${i + 1}`,
          headline: era.label,
          subline: era.summary,
          stampText: `${cases.length}件収録`,
          stampTone: activeCnt > 0 ? "active" : "historical",
          stats: [
            { label: "収録件数", val: `${cases.length}件` },
            { label: "捜査継続中", val: `${activeCnt}件` },
            { label: "時効・歴史的", val: `${expiredCnt + histCnt}件` },
          ],
        },
      },
      insights: [
        {
          hudLabel: "事件の流れ",
          lines: [{ text: lineA }, { text: lineB }],
          visual: {
            kind: "timeline",
            heading: `${era.label} — 主な事件の年表`,
            badge: `CHRONOLOGY // ${era.short}`,
            status: activeCnt > 0 ? "active" : "historical",
            items: tlItems,
          },
        },
        {
          hudLabel: "収録一覧",
          lines: [
            { text: `この時代では、捜査継続中が${activeCnt}件、時効成立が${expiredCnt}件、歴史的未解決が${histCnt}件です。` },
            { text: "年表の各行から詳細ファイルを開き、遺留品や公式窓口を確認できます。" },
          ],
          visual: {
            kind: "case-grid",
            heading: `${era.label} の収録事件ファイル`,
            badge: `INDEX // ${cases.length} CASES`,
            cards: cases.slice(0, 6).map((c) => ({
              code: c.code,
              year: `${c.year}年`,
              title: c.title,
              location: c.region === "japan" ? c.location.split("（")[0] : c.country,
              status: c.status,
              statusLabel: c.statusLabel,
              note: c.categoryLabel,
            })),
          },
        },
      ],
      outro: {
        hudLabel: "まとめ",
        headline: `${era.label} のポイント`,
        points: [
          `対象期間：${era.short}（収録 ${cases.length} 事件）`,
          `内訳：捜査継続中 ${activeCnt}件 ／ 時効成立 ${expiredCnt}件 ／ 歴史的未解決 ${histCnt}件`,
          "年表セクションから各事件の詳細ファイルへ直接アクセス可能",
        ],
        footerNote: "未解決事件アーカイブ 年代別・時系列年表",
        lines: [{ text: era.outroLine }],
      },
    };
  });
}

function buildMilestoneVideos() {
  const milestones = [
    {
      id: "milestone-1975",
      year: 1975,
      title: "1975年：三億円事件の刑事公訴時効が成立",
      summary: "1975年12月10日、延べ約17万人の捜査員を投入した三億円事件が窃盗罪の公訴時効（7年）を迎えた節目。",
      regionLabel: "日本 · 法制度の節目",
      introLines: [
        { text: "1975年12月10日、三億円事件の刑事公訴時効が成立しました。" },
        { text: "延べ約17万人の捜査員を投入しながら、窃盗罪の7年という期限を迎えました。" },
      ],
      tlItems: [
        { date: "1968年12月10日", text: "府中市の路上で偽白バイ警官が現金輸送車ごと約3億円を奪う。" },
        { date: "1974年", text: "広く配られたモンタージュ写真が別人の顔から作られたものとして破棄。" },
        { date: "1975年12月10日", text: "窃盗罪の公訴時効（7年）が成立し、刑事訴追ができなくなる。" },
        { date: "1988年", text: "民事上の時効（20年）も成立。" },
      ],
      insight1Lines: [
        { text: "負傷者がいなかったため適用罪名は窃盗罪となり、当時の公訴時効は7年でした。" },
        { text: "1975年の刑事時効に続き、1988年には民事上の時効も成立しています。" },
      ],
      compLeft: {
        title: "刑事上の時効（1975年）",
        tone: "expired",
        items: ["窃盗罪の公訴時効は7年", "1975年12月10日に成立", "延べ約17万人の捜査員を投入"],
      },
      compRight: {
        title: "残された記録（124点）",
        tone: "historical",
        items: ["偽白バイ（ヤマハ350R1改造）など遺留品124点", "記番号を控えた500円札2,000枚は未発見", "昭和を代表する未解決事件として記録"],
      },
      insight2Lines: [
        { text: "124点の遺留品が残されながら、記番号を控えた500円札は1枚も見つかりませんでした。" },
        { text: "公訴時効という制度を広く社会に意識させた大きな節目となりました。" },
      ],
      outroLine: "三億円事件の時効成立は、その後の捜査史と時効議論の原点の一つとして記録されています。",
    },
    {
      id: "milestone-2000",
      year: 2000,
      title: "2000年：グリコ・森永事件の全事件が時効成立",
      summary: "2000年2月13日、1985年2月の青酸入り菓子放置事件の時効により、警察庁広域重要指定114号事件すべてが時効を迎えた。",
      regionLabel: "日本 · 広域捜査の節目",
      introLines: [
        { text: "2000年2月13日、グリコ・森永事件の一連の事件すべてが公訴時効を迎えました。" },
        { text: "警察庁広域重要指定114号事件として府県をまたいだ捜査の区切りとなりました。" },
      ],
      tlItems: [
        { date: "1984年3月18日", text: "西宮市で江崎グリコ社長が誘拐され、3日後に自力で脱出。" },
        { date: "1984年10月〜1985年2月", text: "大阪・兵庫・京都・愛知・東京で青酸入り菓子が見つかる。" },
        { date: "1985年8月12日", text: "「かい人21面相」から終結宣言が届き、動きが止まる。" },
        { date: "2000年2月13日", text: "1985年2月の事件が時効となり、全事件の公訴時効が成立。" },
      ],
      insight1Lines: [
        { text: "1984年3月の社長誘拐から1年5か月続いた脅迫と毒物放置は、1985年8月に止まりました。" },
        { text: "最後となった1985年2月の事件が2000年2月に時効を迎え、全件が未解決のまま終結しました。" },
      ],
      compLeft: {
        title: "広域・劇場型犯罪の特徴",
        tone: "expired",
        items: ["兵庫・大阪・京都・滋賀・愛知・東京へ拡大", "報道機関へ多数の挑戦状を送付", "現金を一度も受け取らず終結"],
      },
      compRight: {
        title: "捜査上の教訓と記録",
        tone: "historical",
        items: ["都道府県警の枠を超えた広域連携の課題", "警察庁広域重要指定114号として記録", "食品の安全包装対策が進む契機に"],
      },
      insight2Lines: [
        { text: "府県境を越えた捜査連携の重要性が浮き彫りになり、広域捜査体制の見直しにつながりました。" },
        { text: "食品業界でも包装の安全対策が進むなど、社会に大きな影響を残しました。" },
      ],
      outroLine: "2000年の全件時効成立は、広域捜査と食品防犯のあり方を変えた歴史的節目です。",
    },
    {
      id: "milestone-2007",
      year: 2007,
      title: "2007年：警察庁「捜査特別報奨金制度」創設",
      summary: "社会的反響の大きい重要未解決事件で、有力情報の提供者へ公費で報奨金（原則上限300万円・特例最大1,000万円）を支払う制度が発足。",
      regionLabel: "日本 · 制度創設",
      introLines: [
        { text: "2007年、警察庁は「捜査特別報奨金制度」を創設しました。" },
        { text: "重要未解決事件の解決に結び付く有力情報の提供者に、公費で報奨金を支払う制度です。" },
      ],
      tlItems: [
        { date: "2007年", text: "警察庁が公的懸賞金制度「捜査特別報奨金制度」を開始。" },
        { date: "原則上限 300万円", text: "被疑者の検挙や解決に結び付く有力情報の提供者に支給（特例で最大1,000万円）。" },
        { date: "私的懸賞金の併設", text: "世田谷・八王子・柴又など一部事件では遺族や有志の私的懸賞金も併設。" },
        { date: "2026年現在", text: "当アーカイブ収録の国内6事件が捜査特別報奨金の対象として広告されている。" },
      ],
      insight1Lines: [
        { text: "公的報奨金は原則上限300万円、特例で最大1,000万円が設定されます。" },
        { text: "世田谷や八王子、柴又の事件では、遺族や有志による私的懸賞金も併設されています。" },
      ],
      compLeft: {
        title: "公的報奨金（警察庁）",
        tone: "active",
        items: ["原則上限300万円（特例最大1,000万円）", "対象事件と期間を警察庁が公式広告", "検挙・解決への寄与度に応じて支給"],
      },
      compRight: {
        title: "当アーカイブの対象6事件",
        tone: "historical",
        items: ["世田谷一家・八王子スーパー・柴又女子大生", "熊取町女児・京都精華大・旧群馬町一家", "いずれも公式窓口で情報受付中"],
      },
      insight2Lines: [
        { text: "当アーカイブに収録する日本の6事件が、2026年現在も報奨金対象となっています。" },
        { text: "些細な記憶や目撃情報の提供を後押しし、風化を防ぐ仕組みとして機能しています。" },
      ],
      outroLine: "捜査特別報奨金制度は、市民からの情報提供と公開捜査をつなぐ重要な柱です。",
    },
    {
      id: "milestone-2010",
      year: 2010,
      title: "2010年：殺人罪など重大凶悪事件の公訴時効廃止",
      summary: "2010年4月27日施行の改正刑事訴訟法により、人を死亡させた罪で法定刑の上限が死刑の犯罪の公訴時効が廃止された。",
      regionLabel: "日本 · 改正刑事訴訟法",
      introLines: [
        { text: "2010年4月27日、殺人罪など重大凶悪事件の公訴時効が廃止されました。" },
        { text: "改正刑事訴訟法の施行により、未解決事件の捜査のあり方が大きく変わりました。" },
      ],
      tlItems: [
        { date: "2010年3月30日", text: "警察庁長官狙撃事件が殺人未遂罪の時効（15年）を迎える。" },
        { date: "2010年4月27日", text: "改正刑事訴訟法が施行。法定刑の上限が死刑の致死罪の時効が廃止。" },
        { date: "遡及の境界", text: "施行時点で未成立だった事件は時効撤廃。すでに時効成立済みの事件は対象外。" },
        { date: "2025年の実例", text: "1999年発生の名古屋市西区主婦殺害事件で、26年後に容疑者逮捕に至る。" },
      ],
      insight1Lines: [
        { text: "施行時点で時効が未成立だった世田谷・八王子・柴又・旧群馬町などは期限なく捜査が続きます。" },
        { text: "一方、すでに時効が成立していた井の頭公園や三億円事件などは遡及の対象外となりました。" },
      ],
      compLeft: {
        title: "時効廃止（捜査継続）",
        tone: "active",
        items: ["世田谷一家殺害事件（2000年）", "八王子スーパー・柴又・旧群馬町（1995〜98年）", "京都精華大学学生殺害事件（2007年）"],
      },
      compRight: {
        title: "施行前に時効成立（対象外）",
        tone: "expired",
        items: ["井の頭公園バラバラ殺人（2009年時効）", "警察庁長官狙撃（殺人未遂・2010年3月時効）", "三億円・グリコ森永・赤報隊・パラコート"],
      },
      insight2Lines: [
        { text: "時効廃止と科学捜査の進歩により、20年以上前の事件が動き出す例が現れています。" },
        { text: "1999年の名古屋市西区主婦殺害事件も、26年後の2025年に容疑者逮捕に至りました。" },
      ],
      outroLine: "2010年の公訴時効廃止は、時間を味方につけて真相を追う「時効なき捜査」の出発点です。",
    },
    {
      id: "milestone-2020",
      year: 2020,
      title: "2020年：ゾディアック事件の暗号「Z340」を51年ぶり解読",
      summary: "2020年12月、民間3人の研究チームが1969年送付の難関暗号Z340の解読に成功しFBIも確認。計算機解析の進歩を示した節目。",
      regionLabel: "世界 · 科学・暗号解析の節目",
      introLines: [
        { text: "2020年12月、ゾディアック事件の難関暗号「Z340」が51年ぶりに解読されました。" },
        { text: "民間の3人の研究チームが計算機解析で解き明かし、FBIも正当性を確認しました。" },
      ],
      tlItems: [
        { date: "1969年11月", text: "ゾディアックを名乗る犯人が340文字の暗号文「Z340」を新聞社に送付。" },
        { date: "51年間未解読", text: "単一換字だけでなく斜め方向の転置など複雑な仕組みで解読を阻んだ。" },
        { date: "2020年12月", text: "民間の3人チームが計算機ソフトウェアで解読に成功し、FBIも確認。" },
        { date: "残る課題", text: "文中に犯人の名前はなく、事件そのものは現在も未解決として捜査継続。" },
      ],
      insight1Lines: [
        { text: "1969年11月に送られたZ340は、半世紀以上にわたり世界中の暗号研究者を悩ませてきました。" },
        { text: "2020年12月に民間チームが解読に成功し、現代の計算機解析の威力を示しました。" },
      ],
      compLeft: {
        title: "解読済みの暗号",
        tone: "historical",
        items: ["Z408（1969年・高校教師夫妻が解読）", "Z340（2020年・民間3人チームが解読）", "FBIもZ340の解読を確認"],
      },
      compRight: {
        title: "今後の未解決課題",
        tone: "active",
        items: ["Z340本文に犯人名は含まれず", "Z13（13文字）・Z32は未解読", "FBIと地元警察は現在も未解決と認定"],
      },
      insight2Lines: [
        { text: "Z340の解読で犯人名は出ませんでしたが、長期未解決の証拠が新技術で動く象徴となりました。" },
        { text: "DNA型鑑定や同位体分析と並び、科学技術の進歩が過去の記録を再び照らしています。" },
      ],
      outroLine: "51年越しのZ340解読は、技術進歩が古い未解決資料に新たな光を当てる好例です。",
    },
  ];

  return milestones.map((m, i) => ({
    id: m.id,
    group: "milestones",
    section: "timeline",
    targetId: `milestone-${m.year}`,
    categoryLabel: "制度・節目",
    code: `MS-${m.year}`,
    title: m.title,
    posterHeadline: `${m.year}年の節目`,
    posterSub: m.title.replace(/^\d{4}年：/, ""),
    summary: m.summary,
    topics: ["制度・節目", `${m.year}年`, m.regionLabel.split(" · ")[0]],
    bgmKey: BGM_KEYS[(i + 2) % BGM_KEYS.length],
    theme: { bg1: "#151411", bg2: "#262218", accent: "#D4B06A", brass: "#E0BC74", stamp: "#D4534E" },
    intro: {
      hudLabel: "歴史的節目",
      lines: m.introLines,
      visual: {
        kind: "dossier-cover",
        kicker: `HISTORICAL MILESTONE // ${m.year}`,
        headline: m.title,
        subline: m.summary,
        stampText: `${m.year}年`,
        stampTone: m.year >= 2007 ? "active" : "expired",
        stats: [
          { label: "節目の年", val: `${m.year}年` },
          { label: "区分", val: m.regionLabel.split(" · ")[1] },
          { label: "位置づけ", val: "年表重要項目" },
        ],
      },
    },
    insights: [
      {
        hudLabel: "経緯",
        lines: m.insight1Lines,
        visual: {
          kind: "timeline",
          heading: `${m.year}年の節目 — 経緯と背景`,
          badge: `MILESTONE // ${m.year}`,
          status: m.year >= 2007 ? "active" : "expired",
          items: m.tlItems,
        },
      },
      {
        hudLabel: "影響と整理",
        lines: m.insight2Lines,
        visual: {
          kind: "comparison",
          heading: "制度・事件への影響を比較整理",
          badge: `ANALYSIS // ${m.year}`,
          left: m.compLeft,
          right: m.compRight,
        },
      },
    ],
    outro: {
      hudLabel: "まとめ",
      headline: `${m.year}年の節目 — 要点`,
      points: [
        m.title,
        trimText(m.summary, 52),
        "年代別・時系列年表で関連事件とあわせて確認可能",
      ],
      footerNote: "未解決事件アーカイブ 制度・歴史的節目解説",
      lines: [{ text: m.outroLine }],
    },
  }));
}

function buildMapVideos(japanCases, worldCases) {
  const tokyoCases = japanCases.filter(isTokyoCase);
  const kansaiWestCases = japanCases.filter((c) => !isTokyoCase(c) && c.lng < 137.0);
  const americasCases = worldCases.filter((c) => c.lng < -10);
  const europeCases = worldCases.filter((c) => c.lng >= -10);

  const mapDefs = [
    {
      id: "map-japan",
      mode: "japan",
      title: "日本マップ総覧 — 北海道から西日本まで全14事件の分布",
      posterHeadline: "日本 発生マップ総覧",
      posterSub: "北海道・関東・関西・西日本の全14事件",
      summary: "日本の収録14事件の地理分布を俯瞰。東京都内7件の集中、関西・西日本の5件、群馬・北海道の各事案を地図で整理。",
      cases: japanCases,
      mapRegion: "japan",
      introLines: [
        { text: "日本マップに収録する未解決事件は、北海道から西日本まで全14件にのぼります。" },
        { text: "地域ごとの分布と捜査状況の全体像を地図で確認します。" },
      ],
      insight1Lines: [
        { text: "14件のうち半数の7件が東京都内に集中しており、関西・西日本にも5件が分布します。" },
        { text: "ほかに群馬県旧群馬町の指名手配事案、北海道室蘭市の失踪事案が収録されています。" },
      ],
      insight2Lines: [
        { text: "現在も捜査継続中は7件あり、うち6件が警察庁の捜査特別報奨金の対象です。" },
        { text: "発生マップ上のピンをクリックすると、各地点の事件詳細へ直接移動できます。" },
      ],
      outroLine: "日本の14事件は都市部から地方まで広がり、今も7件で捜査が続けられています。",
    },
    {
      id: "map-tokyo",
      mode: "japan",
      title: "東京都エリア拡大ファイル — 都内7事件の地理と時代",
      posterHeadline: "東京都エリア 7事件",
      posterSub: "世田谷・八王子・柴又・府中・荒川・三鷹・足立",
      summary: "日本マップの東京拡大枠に並ぶ7事件（世田谷・八王子・柴又・三億円・長官狙撃・井の頭・下山）を時効の有無と地理で整理。",
      cases: tokyoCases,
      mapRegion: "tokyo",
      introLines: [
        { text: "日本マップの東京拡大枠には、1949年から2000年までの7つの事件が集まっています。" },
        { text: "西部の八王子・府中・三鷹から、世田谷、東部の荒川・足立・葛飾まで分布します。" },
      ],
      insight1Lines: [
        { text: "世田谷一家、八王子スーパー、柴又女子大生の3件は2010年の時効廃止で今も捜査継続中です。" },
        { text: "いずれも警察庁の捜査特別報奨金対象で、警視庁が情報提供を求めています。" },
      ],
      insight2Lines: [
        { text: "一方、三億円、井の頭公園、警察庁長官狙撃の3件は2010年以前に公訴時効が成立しました。" },
        { text: "1949年の下山事件は、自殺か他殺かの結論が出ないまま歴史的未解決とされています。" },
      ],
      outroLine: "都内7事件のうち現在も捜査が続く3件は、警視庁の公式窓口で情報が受け付けられています。",
    },
    {
      id: "map-kansai-west",
      mode: "japan",
      title: "関西・西日本エリア — 兵庫・大阪・京都・広島の5事件",
      posterHeadline: "関西・西日本 5事件",
      posterSub: "グリコ森永・赤報隊・パラコート・熊取町・京都精華大",
      summary: "関西から西日本にかけて起きた5事件を整理。1980年代の広域・社会震撼事件3件と、2000年代の報奨金対象2件を比較。",
      cases: kansaiWestCases,
      mapRegion: "japan",
      introLines: [
        { text: "関西から西日本にかけては、性格の異なる5つの重要未解決事件が収録されています。" },
        { text: "1980年代の時効成立事件3件と、2000年代の捜査継続中2件を見ていきます。" },
      ],
      insight1Lines: [
        { text: "1984年のグリコ・森永事件、85年のパラコート連続毒殺、87年の阪神支局襲撃はいずれも時効成立です。" },
        { text: "兵庫・大阪・広島など広域にまたがり、当時の社会に強い衝撃を与えました。" },
      ],
      insight2Lines: [
        { text: "一方、2003年の大阪・熊取町女児行方不明と2007年の京都精華大生殺害は捜査が続いています。" },
        { text: "いずれも捜査特別報奨金の対象で、大阪府警・京都府警が公式窓口を設けています。" },
      ],
      outroLine: "関西・西日本でも、2000年代の2事件については現在も継続的な情報提供が呼びかけられています。",
    },
    {
      id: "map-americas",
      mode: "world",
      title: "北米・大西洋エリア — 米国5事件とメアリー・セレスト号",
      posterHeadline: "北米・大西洋 6事件",
      posterSub: "米国の5大未解決事件と大西洋の幽霊船",
      summary: "カリフォルニアのゾディアック＆ブラック・ダリア、北西部のD.B.クーパー、ボストンのガードナー美術館、コロラドのジョンベネ、大西洋の帆船を俯瞰。",
      cases: americasCases,
      mapRegion: "world",
      introLines: [
        { text: "世界マップの西半球には、アメリカ国内の5事件と大西洋上の1事件を収録しています。" },
        { text: "西海岸から東海岸、さらにアゾレス諸島沖まで広がる6つの事案を整理します。" },
      ],
      insight1Lines: [
        { text: "西海岸では1947年のブラック・ダリア、68年のゾディアック、71年のD.B.クーパーが発生しました。" },
        { text: "内陸コロラドのジョンベネ事件とボストンのガードナー美術館盗難事件は今も捜査が継続中です。" },
      ],
      insight2Lines: [
        { text: "大西洋アゾレス諸島沖で見つかった1872年のメアリー・セレスト号は、航海史上屈指の謎です。" },
        { text: "米国の事件ではFBIアーカイブや美術館・ボルダー市警の公式ページも参照できます。" },
      ],
      outroLine: "北米の3事件は今も公的捜査や高額懸賞金が続き、最新のDNAや情報解析が行われています。",
    },
    {
      id: "map-europe",
      mode: "world",
      title: "欧州・ロシアエリア — 英・独・露・諾の4つの歴史的未解決",
      posterHeadline: "欧州・ロシア 4事件",
      posterSub: "ロンドン・バイエルン・ウラル山脈・ベルゲン",
      summary: "切り裂きジャック（英）、ヒンターカイフェック（独）、ディアトロフ峠（旧ソ連）、イスダルの女（諾）の欧州・ロシア4事件を解説。",
      cases: europeCases,
      mapRegion: "world",
      introLines: [
        { text: "ヨーロッパからウラル山脈にかけては、4つの著名な歴史的未解決事件が並びます。" },
        { text: "19世紀ロンドンから冷戦期ノルウェーまで、時代も舞台も異なる4件を俯瞰します。" },
      ],
      insight1Lines: [
        { text: "1888年ロンドンの切り裂きジャックと、1922年ドイツ孤立農場のヒンターカイフェック事件。" },
        { text: "いずれも100年以上前の事件ですが、公文書や地理プロファイリングなど多角的な検証が続きます。" },
      ],
      insight2Lines: [
        { text: "1959年ウラル山脈のディアトロフ峠では、2020〜21年に板状雪崩による科学的説明が示されました。" },
        { text: "1970年ノルウェーのイスダルの女では、歯の同位体分析で出身地域の推定が進みました。" },
      ],
      outroLine: "欧州・ロシアの4事件は、歴史記録と現代の科学分析が交差する象徴的なアーカイブです。",
    },
  ];

  return mapDefs.map((md, i) => ({
    id: md.id,
    group: "maps",
    section: "map",
    targetId: md.mode,
    categoryLabel: "発生マップ",
    code: `MAP-0${i + 1}`,
    title: md.title,
    posterHeadline: md.posterHeadline,
    posterSub: md.posterSub,
    summary: md.summary,
    topics: ["発生マップ", md.posterHeadline, `${md.cases.length}件`],
    bgmKey: BGM_KEYS[(i + 1) % BGM_KEYS.length],
    theme: { bg1: "#101419", bg2: "#1B2531", accent: "#6F9CCF", brass: "#D4B06A", stamp: "#D4534E" },
    intro: {
      hudLabel: "エリアマップ",
      lines: md.introLines,
      visual: {
        kind: "multi-map",
        region: md.mapRegion,
        title: md.posterHeadline,
        subtitle: md.posterSub,
        pins: md.cases.map((c) => ({
          id: c.id,
          title: c.title.replace("事件", ""),
          year: c.year,
          lat: c.lat,
          lng: c.lng,
          inTokyo: isTokyoCase(c),
          status: c.status,
        })),
      },
    },
    insights: [
      {
        hudLabel: "分布と傾向",
        lines: md.insight1Lines,
        visual: {
          kind: "case-grid",
          heading: `${md.posterHeadline} — 収録事件インデックス`,
          badge: `GEOGRAPHIC INDEX // ${md.cases.length} CASES`,
          cards: md.cases.slice(0, 6).map((c) => ({
            code: c.code,
            year: `${c.year}年`,
            title: c.title,
            location: c.region === "japan" ? c.location.split("（")[0] : c.country,
            status: c.status,
            statusLabel: c.statusLabel,
            note: c.categoryLabel,
          })),
        },
      },
      {
        hudLabel: "捜査状況",
        lines: md.insight2Lines,
        visual: {
          kind: "timeline",
          heading: `${md.posterHeadline} — 発生年順の整理`,
          badge: `MAP CHRONOLOGY`,
          status: md.cases.some((c) => c.status === "active") ? "active" : "historical",
          items: [...md.cases]
            .sort((a, b) => a.year - b.year)
            .slice(0, 5)
            .map((c) => ({
              date: `${c.year}年`,
              text: `${c.title}（${c.statusLabel}）`,
            })),
        },
      },
    ],
    outro: {
      hudLabel: "まとめ",
      headline: `${md.posterHeadline} の要点`,
      points: [
        `対象エリアの収録件数：${md.cases.length}件`,
        `捜査継続中：${md.cases.filter((c) => c.status === "active").length}件 ／ 時効・歴史的：${md.cases.filter((c) => c.status !== "active").length}件`,
        "発生マップのピンから各事件の詳細ファイルへ直接ジャンプ可能",
      ],
      footerNote: "未解決事件アーカイブ 発生マップガイド",
      lines: [{ text: md.outroLine }],
    },
  }));
}

function buildKnowledgeVideos() {
  return [
    {
      id: "knowledge-statute",
      group: "knowledge",
      section: "knowledge",
      targetId: "knowledge",
      categoryLabel: "法制度・捜査",
      code: "NOTE-01",
      title: "解説：2010年「殺人罪等の公訴時効廃止」と遡及対象の違い",
      posterHeadline: "公訴時効廃止の仕組み",
      posterSub: "2010年改正刑事訴訟法と時効の境界",
      summary: "2010年4月27日施行の改正刑事訴訟法で、法定刑の上限が死刑の致死罪の公訴時効が廃止。遡及対象と対象外の違いを整理。",
      topics: ["公訴時効廃止", "2010年改正", "刑事訴訟法"],
      bgmKey: "Dm",
      theme: { bg1: "#141210", bg2: "#241917", accent: "#D4534E", brass: "#D4B06A", stamp: "#E05252" },
      intro: {
        hudLabel: "法制度 NOTE 01",
        lines: [
          { text: "未解決事件でなぜ時効になる事件と、ならない事件があるのでしょうか。" },
          { text: "鍵となるのが、2010年4月27日に施行された改正刑事訴訟法です。" },
        ],
        visual: {
          kind: "dossier-cover",
          kicker: "NOTE 01 // STATUTE OF LIMITATIONS",
          headline: "2010年「殺人罪等の公訴時効廃止」",
          subline: "人を死亡させた罪のうち、法定刑の上限が死刑の犯罪（殺人罪・強盗殺人罪など）の公訴時効が廃止された。",
          stampText: "2010年4月施行",
          stampTone: "active",
          stats: [
            { label: "対象犯罪", val: "上限死刑の致死罪" },
            { label: "施行前未成立", val: "時効撤廃" },
            { label: "施行前成立済", val: "遡及対象外" },
          ],
        },
      },
      insights: [
        {
          hudLabel: "適用の違い",
          lines: [
            { text: "施行時点でまだ時効を迎えていなかった世田谷・八王子・柴又などは、期限なく捜査が続きます。" },
            { text: "反対に三億円・グリコ森永・井の頭公園や、殺人未遂の警察庁長官狙撃は対象外となりました。" },
          ],
          visual: {
            kind: "comparison",
            heading: "公訴時効廃止の適用ライン（2010年4月27日）",
            badge: "LEGAL BOUNDARY",
            left: {
              title: "時効なし（捜査継続）",
              tone: "active",
              items: ["世田谷一家殺害事件（2000年）", "八王子スーパー・柴又・旧群馬町", "京都精華大学学生殺害事件（2007年）"],
            },
            right: {
              title: "遡及対象外（時効成立）",
              tone: "expired",
              items: ["三億円（1975）・グリコ森永（2000）", "井の頭公園（2009年4月時効成立）", "長官狙撃（殺人未遂・2010年3月時効）"],
            },
          },
        },
        {
          hudLabel: "時効なき捜査",
          lines: [
            { text: "公訴時効がなくなったことで、発生から20年以上たっても検挙に至る道が開かれました。" },
            { text: "実際に1999年の名古屋市西区主婦殺害事件は、26年後の2025年に容疑者逮捕に至っています。" },
          ],
          visual: {
            kind: "evidence",
            heading: "時効廃止がもたらした変化",
            badge: "IMPACT OF REFORM",
            status: "active",
            keywords: ["時効撤廃", "継続捜査", "長期未解決の進展"],
            items: [
              { tag: "POINT 01", text: "殺人罪・強盗殺人罪など上限が死刑の致死罪は、何年経過しても公訴提起が可能。" },
              { tag: "POINT 02", text: "施行日前にすでに時効が完成していた事件には遡及適用されない。" },
              { tag: "POINT 03", text: "殺人未遂など致死罪ではない罪は時効廃止の対象外（長官狙撃は施行約1か月前に時効）。" },
            ],
          },
        },
      ],
      outro: {
        hudLabel: "まとめ",
        headline: "公訴時効廃止の要点",
        points: [
          "2010年4月27日施行で殺人罪・強盗殺人罪等の時効を廃止",
          "施行時点で未成立の事件は期限なく捜査が継続",
          "施行前に時効成立済みの事件や殺人未遂は対象外",
        ],
        footerNote: "未解決事件アーカイブ 法制度・捜査知識 NOTE 01",
        lines: [{ text: "時効廃止の基準を知ることで、各事件の現在の法的位置づけが明確になります。" }],
      },
    },
    {
      id: "knowledge-reward",
      group: "knowledge",
      section: "knowledge",
      targetId: "knowledge",
      categoryLabel: "法制度・捜査",
      code: "NOTE-02",
      title: "解説：警察庁「捜査特別報奨金制度」と私的懸賞金の仕組み",
      posterHeadline: "捜査特別報奨金制度",
      posterSub: "2007年創設の公的懸賞金と私的懸賞金",
      summary: "原則上限300万円（特例最大1,000万円）の公的報奨金制度と、遺族・有志団体による私的懸賞金の併設について整理。",
      topics: ["捜査特別報奨金", "公的上限300万円", "私的懸賞金"],
      bgmKey: "Am",
      theme: { bg1: "#151310", bg2: "#262117", accent: "#D4B06A", brass: "#E0BC74", stamp: "#D4534E" },
      intro: {
        hudLabel: "法制度 NOTE 02",
        lines: [
          { text: "2007年に創設された警察庁の「捜査特別報奨金制度」は、公的な懸賞金制度です。" },
          { text: "重要未解決事件で検挙や解決に結び付く有力情報の提供者へ報奨金が支払われます。" },
        ],
        visual: {
          kind: "dossier-cover",
          kicker: "NOTE 02 // PUBLIC REWARD SYSTEM",
          headline: "警察庁「捜査特別報奨金制度」",
          subline: "社会的反響の大きい重要未解決事件において、有力な情報提供者へ公費で報奨金を支払う制度。",
          stampText: "公的懸賞金",
          stampTone: "active",
          stats: [
            { label: "創設年", val: "2007年" },
            { label: "公的上限", val: "原則300万円" },
            { label: "特例上限", val: "最大1,000万円" },
          ],
        },
      },
      insights: [
        {
          hudLabel: "公的と私的",
          lines: [
            { text: "公的報奨金は原則上限300万円、特に必要な事案では特例で最大1,000万円となります。" },
            { text: "さらに世田谷・八王子・柴又などでは遺族や有志団体による私的懸賞金も併設されています。" },
          ],
          visual: {
            kind: "comparison",
            heading: "公的報奨金と私的懸賞金の役割",
            badge: "REWARD STRUCTURE",
            left: {
              title: "捜査特別報奨金（公的）",
              tone: "active",
              items: ["警察庁が対象事件と期間を広告", "原則上限300万円（特例最大1,000万円）", "検挙・解決への寄与度に応じて支給"],
            },
            right: {
              title: "私的懸賞金（遺族・有志）",
              tone: "historical",
              items: ["世田谷：公的＋私的で合計上限2,000万円", "柴又：合計上限800万円", "八王子：合計上限600万円"],
            },
          },
        },
        {
          hudLabel: "対象事件",
          lines: [
            { text: "当アーカイブでは国内6事件と、ボストン・ガードナー美術館の最大1,000万ドル懸賞を収録。" },
            { text: "「報奨金・懸賞対象」フィルターから対象事件だけを一覧で確認できます。" },
          ],
          visual: {
            kind: "evidence",
            heading: "当アーカイブ収録の報奨金・懸賞対象",
            badge: "ACTIVE REWARD CASES",
            status: "active",
            keywords: ["国内6件", "海外1件", "公式広告確認"],
            items: [
              { tag: "TOKYO (3)", text: "世田谷一家（上限2,000万円）、柴又女子大生（上限800万円）、八王子スーパー（上限600万円）。" },
              { tag: "REGIONAL (3)", text: "熊取町小4女児、京都精華大生、旧群馬町一家（各公的上限300万円）。" },
              { tag: "WORLD (1)", text: "ガードナー美術館盗難事件：作品返還につながる情報に最大1,000万ドル（期限なし）。" },
            ],
          },
        },
      ],
      outro: {
        hudLabel: "まとめ",
        headline: "報奨金制度の要点",
        points: [
          "2007年創設の公的報奨金は原則上限300万円（特例1,000万円）",
          "一部事件では遺族・有志による私的懸賞金も併設",
          "最新の対象期間や条件は警察庁の公式ページで確認可能",
        ],
        footerNote: "未解決事件アーカイブ 法制度・捜査知識 NOTE 02",
        lines: [{ text: "報奨金制度の対象事件は、現在も公式窓口で広く情報提供が呼びかけられています。" }],
      },
    },
    {
      id: "knowledge-forensics",
      group: "knowledge",
      section: "knowledge",
      targetId: "knowledge",
      categoryLabel: "法制度・捜査",
      code: "NOTE-03",
      title: "解説：DNA型鑑定・同位体分析・暗号解析と長期未解決の進展",
      posterHeadline: "科学捜査の進歩",
      posterSub: "DNA型・同位体分析・計算機解析が照らす証拠",
      summary: "高感度DNA型鑑定、歯や遺留品の同位体分析、暗号の計算機解析など、20〜50年後の新発見につながる現代科学捜査を解説。",
      topics: ["DNA型鑑定", "同位体分析", "暗号解析"],
      bgmKey: "Em",
      theme: { bg1: "#10151A", bg2: "#1B2733", accent: "#6F9CCF", brass: "#D4B06A", stamp: "#7AA3D1" },
      intro: {
        hudLabel: "科学捜査 NOTE 03",
        lines: [
          { text: "発生から20年から50年を経た事件でも、新たな事実が明らかになる例が増えています。" },
          { text: "DNA型鑑定、同位体分析、計算機解析という3つの科学技術の役割を見ていきます。" },
        ],
        visual: {
          kind: "dossier-cover",
          kicker: "NOTE 03 // MODERN FORENSICS",
          headline: "DNA型鑑定・デジタル解析と長期未解決の進展",
          subline: "高感度鑑定・同位体分析・計算機解析の進歩が、数十年前の証拠から新たな手がかりを引き出している。",
          stampText: "現代科学捜査",
          stampTone: "historical",
          stats: [
            { label: "生物証拠", val: "高感度DNA型" },
            { label: "出身推定", val: "歯の同位体分析" },
            { label: "文書・暗号", val: "計算機解析" },
          ],
        },
      },
      insights: [
        {
          hudLabel: "3つの技術",
          lines: [
            { text: "世田谷・柴又・ジョンベネ事件ではDNA型が重要な物証として保全・照合されています。" },
            { text: "イスダルの女では歯の同位体分析、ゾディアック事件では計算機による暗号解読が進みました。" },
          ],
          visual: {
            kind: "evidence",
            heading: "長期未解決事件で活用された科学手法",
            badge: "FORENSIC METHODS",
            status: "historical",
            keywords: ["DNA型鑑定", "同位体分析", "計算機暗号解読", "雪氷力学"],
            items: [
              { tag: "DNA", text: "高感度DNA型鑑定により微量の血液・付着資料から型を検出。2025年には26年前の名古屋事件で逮捕。" },
              { tag: "ISOTOPE", text: "イスダルの女の歯の同位体分析（2017年）で、1930年頃の独ニュルンベルク周辺出身と推定。" },
              { tag: "COMPUTING", text: "ゾディアック暗号Z340を51年ぶりの2020年に計算機解析で解読し、FBIが確認。" },
              { tag: "PHYSICS", text: "ディアトロフ峠事件では2021年にスイス研究者が板状雪崩モデルを論文発表。" },
            ],
          },
        },
        {
          hudLabel: "未来への鍵",
          lines: [
            { text: "証拠が適切に保管されていれば、数十年後に新しい解析技術で扉が開くことがあります。" },
            { text: "そこに人々の些細な記憶と情報提供が重なることが、長期未解決を動かす鍵になります。" },
          ],
          visual: {
            kind: "mysteries",
            heading: "長期未解決が動き出す2つの条件",
            badge: "PATH TO RESOLUTION",
            items: [
              "証拠の長期保全と、高感度DNA鑑定・デジタル解析など技術進歩の継続。",
              "事件を風化させず、ささいな記憶でも公式窓口へ届ける情報提供の積み重ね。",
            ],
            statusBox: {
              status: "active",
              statusLabel: "継続検証",
              statuteNote: "2010年時効廃止により国内の重大事件は期限なく捜査継続",
              reward: false,
              rewardText: "",
              hasOfficialLinks: true,
            },
          },
        },
      ],
      outro: {
        hudLabel: "まとめ",
        headline: "科学捜査の要点",
        points: [
          "DNA型鑑定・同位体分析・計算機解析が過去の証拠を再評価",
          "26年後に逮捕に至った名古屋市西区事件など進展の実例も増加",
          "「時効なき捜査」と些細な記憶の提供が解決の鍵",
        ],
        footerNote: "未解決事件アーカイブ 法制度・捜査知識 NOTE 03",
        lines: [{ text: "科学捜査の進歩と記憶の継承が、数十年後の解明へとつながっています。" }],
      },
    },
    {
      id: "knowledge-tips",
      group: "knowledge",
      section: "knowledge",
      targetId: "tips",
      categoryLabel: "法制度・捜査",
      code: "TIPS-GUIDE",
      title: "ガイド：公開捜査中の事件と公式情報提供窓口の利用方法",
      posterHeadline: "公式情報提供窓口ガイド",
      posterSub: "警察庁・各都道府県警・FBIの公式リンク",
      summary: "現在も捜査継続中の事件に関する情報提供は、必ず警察庁・警視庁・大阪府警・京都府警・FBI等の公式窓口へ直接送るための案内。",
      topics: ["公式情報提供窓口", "警察庁", "警視庁・各県警・FBI"],
      bgmKey: "Cm",
      theme: { bg1: "#141210", bg2: "#241917", accent: "#D4534E", brass: "#D4B06A", stamp: "#E05252" },
      intro: {
        hudLabel: "情報提供ガイド",
        lines: [
          { text: "ささいな記憶や見かけた特徴が、長期未解決事件の突破口になることがあります。" },
          { text: "当アーカイブから各警察機関の公式情報提供窓口へ進む方法をご案内します。" },
        ],
        visual: {
          kind: "dossier-cover",
          kicker: "OFFICIAL TIP LINES // PUBLIC SAFETY",
          headline: "現在も捜査中の事件に関する公式情報提供窓口",
          subline: "公開捜査中の事件に関する情報は、警察庁・各都道府県警察・海外捜査機関の公式窓口へ直接送ること。",
          stampText: "公式窓口案内",
          stampTone: "active",
          stats: [
            { label: "国内窓口", val: "警察庁・各府県警" },
            { label: "海外窓口", val: "FBI・市警・美術館" },
            { label: "基本原則", val: "公的窓口へ直接送信" },
          ],
        },
      },
      insights: [
        {
          hudLabel: "主な公式窓口",
          lines: [
            { text: "国内では警察庁の捜査特別報奨金ページをはじめ、警視庁・大阪府警・京都府警の公式ページを掲載。" },
            { text: "海外事案についてもFBIやボルダー市警、ガードナー美術館の公式ページへリンクしています。" },
          ],
          visual: {
            kind: "evidence",
            heading: "アーカイブに掲載している主な公式窓口",
            badge: "VERIFIED OFFICIAL LINKS",
            status: "active",
            keywords: ["警察庁", "警視庁", "大阪府警", "京都府警", "FBI"],
            items: [
              { tag: "NPA", text: "警察庁：捜査特別報奨金対象事件一覧（世田谷・八王子・柴又・熊取・京都・旧群馬町）。" },
              { tag: "TOKYO", text: "警視庁：公開捜査一覧（上祖師谷・大和田町・柴又の各特別捜査本部公式ページ）。" },
              { tag: "OSAKA / KYOTO", text: "大阪府警察（熊取町事案）・京都府警察（左京区岩倉幡枝町事案）の公式窓口。" },
              { tag: "GLOBAL", text: "FBI Seeking Information / ボルダー市警 / ガードナー美術館の公式情報窓口。" },
            ],
          },
        },
        {
          hudLabel: "配慮と原則",
          lines: [
            { text: "未解決事件の情報を扱う際は、存命の私人を名指しする誹謗中傷を避けることが不可欠です。" },
            { text: "確かな記憶や手がかりはSNSでの憶測ではなく、必ず公的な捜査機関の窓口へ届けてください。" },
          ],
          visual: {
            kind: "mysteries",
            heading: "情報提供と閲覧にあたっての原則",
            badge: "EDITORIAL & ETHICAL STANDARDS",
            items: [
              "不確かな憶測の拡散や、私人を犯人視する誹謗中傷は行わない。",
              "当時の目撃記憶や遺留品に関する気づきは、直接・正確に警察の公式窓口へ連絡する。",
            ],
            statusBox: {
              status: "active",
              statusLabel: "公開捜査中",
              statuteNote: "各事件ファイル下部の SEC-06 から公式窓口へ直接移動できます",
              reward: false,
              rewardText: "",
              hasOfficialLinks: true,
            },
          },
        },
      ],
      outro: {
        hudLabel: "まとめ",
        headline: "公式窓口利用の要点",
        points: [
          "公開捜査中の事件は各詳細ファイル SEC-06 に公式リンクを掲載",
          "警察庁・警視庁・大阪府警・京都府警・FBI等の正規窓口へ直接連絡",
          "被害者・遺族への配慮と客観的な事実確認を最優先",
        ],
        footerNote: "未解決事件アーカイブ 公式情報提供窓口ガイド",
        lines: [{ text: "各事件の詳細ファイル下部から、そのまま関係機関の公式窓口へ進むことができます。" }],
      },
    },
  ];
}

function buildTopicVideos(allCases) {
  const specs = [
    {
      id: "topic-reward",
      filterKey: "reward",
      title: "特集：報奨金・懸賞金対象の全7事件まとめ",
      posterHeadline: "報奨金・懸賞対象 7事件",
      posterSub: "国内の捜査特別報奨金6件＋ボストン最大1,000万ドル",
      summary: "世田谷・八王子・柴又・熊取町・京都精華大・旧群馬町の国内6件と、ガードナー美術館の1件を一挙に整理。",
      list: allCases.filter((c) => c.reward),
      theme: { bg1: "#151310", bg2: "#262117", accent: "#D4B06A", brass: "#E0BC74", stamp: "#D4534E" },
      introLines: [
        { text: "当アーカイブに収録する24事件のうち、7件が報奨金または懸賞金の対象です。" },
        { text: "日本の警察庁・捜査特別報奨金6件と、アメリカの美術館懸賞1件をまとめて確認します。" },
      ],
      insight2Lines: [
        { text: "国内では世田谷が合計上限2,000万円、柴又が800万円、八王子が600万円と私的懸賞も併設。" },
        { text: "海外ではボストンのガードナー美術館が作品返還に最大1,000万ドルを懸けています。" },
      ],
      outroLine: "一覧の「報奨金・懸賞対象」フィルターで、これら7事件の公式窓口をすぐ確認できます。",
    },
    {
      id: "topic-active",
      filterKey: "active",
      title: "特集：現在も捜査継続中の10事件 — 時効なき捜査の現在地",
      posterHeadline: "現在も捜査継続中 10事件",
      posterSub: "日本7件・アメリカ3件の最新公開情報",
      summary: "2010年時効廃止後の国内7事件（世田谷・八王子・柴又・熊取・京都精華・旧群馬・室蘭）と米国3事件（ゾディアック・ガードナー・ジョンベネ）。",
      list: allCases.filter((c) => c.status === "active"),
      theme: themeForStatus("active"),
      introLines: [
        { text: "収録24事件のうち、10件は2026年現在も公的機関による捜査が続けられています。" },
        { text: "日本の7事件とアメリカの3事件、それぞれの現在地を俯瞰します。" },
      ],
      insight2Lines: [
        { text: "日本では2010年の時効廃止により重大事件の捜査期限がなくなり、旧群馬町では指名手配が継続。" },
        { text: "アメリカでもボルダー市警の2025年末の新鑑定など、現在進行形で検証が続けられています。" },
      ],
      outroLine: "現在も捜査が続く10事件は、記憶を風化させないことと公式窓口への情報提供が鍵となります。",
    },
    {
      id: "topic-expired",
      filterKey: "expired",
      title: "特集：公訴時効が成立した日本の6事件（1968〜1995年）",
      posterHeadline: "公訴時効成立 6事件",
      posterSub: "三億円・グリコ森永・パラコート・赤報隊・井の頭・長官狙撃",
      summary: "2010年の公訴時効廃止以前に時効を迎えた日本の6事件を時代順に整理し、それぞれの時効成立年と背景を振り返る。",
      list: allCases.filter((c) => c.status === "expired"),
      theme: themeForStatus("expired"),
      introLines: [
        { text: "2010年の時効廃止より前に公訴時効を迎えた日本の6事件を整理します。" },
        { text: "1968年の三億円事件から1995年の警察庁長官狙撃事件までの6件です。" },
      ],
      insight2Lines: [
        { text: "三億円は窃盗罪で7年、井の頭公園と長官狙撃は2009〜2010年3月に15年の時効を迎えました。" },
        { text: "長官狙撃は殺人未遂だったため、翌月の時効廃止の対象外となった経緯があります。" },
      ],
      outroLine: "時効成立の6事件は、法改正の歴史と当時の捜査記録を理解する上で欠かせないアーカイブです。",
    },
    {
      id: "topic-historical",
      filterKey: "historical",
      title: "特集：歴史的未解決事件8選 — 1872年〜1971年の謎",
      posterHeadline: "歴史的未解決 8事件",
      posterSub: "日本1件（下山事件）＋世界7件の古典ミステリー",
      summary: "メアリー・セレスト号、切り裂きジャック、ヒンターカイフェック、ブラック・ダリア、下山、ディアトロフ峠、イスダルの女、D.B.クーパーの8件。",
      list: allCases.filter((c) => c.status === "historical"),
      theme: themeForStatus("historical"),
      introLines: [
        { text: "1872年から1971年に起きた歴史的未解決事件8選を一望します。" },
        { text: "日本の下山事件と、世界各地で語り継がれる7つの古典的未解決事案です。" },
      ],
      insight2Lines: [
        { text: "英国立公文書館やFBIの公開資料など、現在も一次資料に基づく歴史研究が続けられています。" },
        { text: "同位体分析や板状雪崩モデルなど、21世紀の科学が新たな視点をもたらした例もあります。" },
      ],
      outroLine: "100年近く前の記録も、客観的な一次資料と現代の科学検証から多角的に読み解けます。",
    },
    {
      id: "topic-murder",
      filterKey: "murder",
      title: "種別ファイル：殺人・強盗事件（11件）の捜査状況と特徴",
      posterHeadline: "殺人・強盗事件 11件",
      posterSub: "日本6件・世界5件の重要未解決ファイル",
      summary: "世田谷・八王子・柴又・井の頭・京都精華大・旧群馬町、そして切り裂きジャック・ゾディアック・ブラックダリア・ヒンターカイフェック・ジョンベネを整理。",
      list: allCases.filter((c) => c.category === "murder"),
      theme: themeForStatus("active"),
      introLines: [
        { text: "アーカイブ最多の種別となる「殺人・強盗」カテゴリには、日米欧の11事件を収録しています。" },
        { text: "国内6件のうち5件は2010年の時効廃止により、現在も捜査が継続中です。" },
      ],
      insight2Lines: [
        { text: "世田谷・柴又・ジョンベネなどDNA型や遺留品が多数残る事件が多い点も特徴です。" },
        { text: "旧群馬町一家3人殺害事件では被疑者が特定され、現在も全国に指名手配されています。" },
      ],
      outroLine: "殺人・強盗カテゴリの多くは時効がなく、現在も国内外の捜査機関が情報を求めています。",
    },
    {
      id: "topic-robbery",
      filterKey: "robbery",
      title: "種別ファイル：強盗・窃盗・ハイジャックの3大事件",
      posterHeadline: "強盗・窃盗・ハイジャック",
      posterSub: "三億円・D.B.クーパー・ガードナー美術館",
      summary: "偽白バイの三億円事件、ボーイング727から降下したD.B.クーパー、警官を装ったガードナー美術館の13点盗難の3件を比較。",
      list: allCases.filter((c) => c.category === "robbery"),
      theme: { bg1: "#141413", bg2: "#24211A", accent: "#D4B06A", brass: "#E0BC74", stamp: "#A1A1AA" },
      introLines: [
        { text: "強盗・窃盗・ハイジャックの種別には、日米を代表する3つの大規模事案を収録しています。" },
        { text: "三億円事件、D.B.クーパー事件、ガードナー美術館盗難事件の共通点を見ていきます。" },
      ],
      insight2Lines: [
        { text: "三億円とガードナー美術館はいずれも警官を装って犯行におよび、負傷者を出さず姿を消しました。" },
        { text: "奪われた現金や名画の大部分がいまだ見つかっていない点も3事件に共通する謎です。" },
      ],
      outroLine: "巧みな変装や計画性と、消えた財物の行方が3事件の大きな焦点となっています。",
    },
    {
      id: "topic-missing",
      filterKey: "missing",
      title: "種別ファイル：失踪・誘拐事件（熊取町・室蘭・メアリーセレスト号）",
      posterHeadline: "失踪・誘拐 3事件",
      posterSub: "白昼の行方不明と大西洋の無人帆船",
      summary: "大阪・熊取町の小4女児行方不明、北海道・室蘭市の女子高生失踪、1872年大西洋のメアリー・セレスト号漂流の3件を整理。",
      list: allCases.filter((c) => c.category === "missing"),
      theme: { bg1: "#11151B", bg2: "#1D2633", accent: "#6F9CCF", brass: "#D4B06A", stamp: "#D4534E" },
      introLines: [
        { text: "失踪・誘拐カテゴリでは、国内の2つの行方不明事案と大西洋の歴史的漂流事件を収録しています。" },
        { text: "大阪・熊取町、北海道・室蘭市、そしてメアリー・セレスト号の3件を確認します。" },
      ],
      insight2Lines: [
        { text: "熊取町と室蘭市はいずれも白昼の市街地で最後の目撃があり、20年以上捜索と捜査が続いています。" },
        { text: "特に熊取町事案は警察庁の捜査特別報奨金対象として、大阪府警が不審車両4車種を公開中です。" },
      ],
      outroLine: "国内の2件は現在も情報提供が求められており、当時の目撃記憶が重要な手がかりになります。",
    },
    {
      id: "topic-mystery-attack",
      filterKey: "mystery",
      title: "種別ファイル：怪死ミステリー・脅迫・襲撃の7事件",
      posterHeadline: "怪死・脅迫・襲撃 7事件",
      posterSub: "下山・ディアトロフ・イスダル・グリコ森永・赤報隊・長官狙撃・パラコート",
      summary: "自殺か他殺か結論が割れた怪死ミステリー3件と、社会を揺るがした脅迫・毒物・襲撃事件4件を横断して解説。",
      list: allCases.filter((c) => ["mystery", "extortion", "attack"].includes(c.category)),
      theme: { bg1: "#131316", bg2: "#212126", accent: "#A3A3AD", brass: "#D4B06A", stamp: "#7AA3D1" },
      introLines: [
        { text: "怪死ミステリー、脅迫・毒物、襲撃事件の3カテゴリから計7事件を横断整理します。" },
        { text: "下山事件・ディアトロフ峠・イスダルの女と、日本の4つの社会震撼事件です。" },
      ],
      insight2Lines: [
        { text: "怪死ミステリー3件は、自然災害や自殺とする見方と他殺・謀略説が長く議論されてきました。" },
        { text: "グリコ森永・パラコート・赤報隊・長官狙撃の4件はいずれも公訴時効が成立しています。" },
      ],
      outroLine: "複数の見解や公的調査報告を並べて確認することで、歴史的背景がより立体的に見えます。",
    },
  ];

  return specs.map((sp, i) => ({
    id: sp.id,
    group: "topics",
    section: "catalog",
    targetId: sp.filterKey,
    categoryLabel: "テーマ特集",
    code: `SPEC-0${i + 1}`,
    title: sp.title,
    posterHeadline: sp.posterHeadline,
    posterSub: sp.posterSub,
    summary: sp.summary,
    topics: ["テーマ特集", sp.posterHeadline, `${sp.list.length}件`],
    bgmKey: BGM_KEYS[i % BGM_KEYS.length],
    theme: sp.theme,
    intro: {
      hudLabel: "特集ファイル",
      lines: sp.introLines,
      visual: {
        kind: "dossier-cover",
        kicker: `SPECIAL COLLECTION // ${sp.code || `SPEC-0${i + 1}`}`,
        headline: sp.posterHeadline,
        subline: sp.summary,
        stampText: `${sp.list.length}件特集`,
        stampTone: sp.list.some((c) => c.status === "active") ? "active" : "historical",
        stats: [
          { label: "対象事件", val: `${sp.list.length}件` },
          { label: "日本", val: `${sp.list.filter((c) => c.region === "japan").length}件` },
          { label: "世界", val: `${sp.list.filter((c) => c.region === "world").length}件` },
        ],
      },
    },
    insights: [
      {
        hudLabel: "該当事件",
        lines: [
          {
            text: `該当するのは${sp.list
              .slice(0, 3)
              .map((c) => c.title)
              .join("、")}${sp.list.length > 3 ? `など全${sp.list.length}件` : ""}です。`,
          },
          { text: "発生年や地域を並べて比較すると、事件ごとの共通点と相違点が浮かび上がります。" },
        ],
        visual: {
          kind: "case-grid",
          heading: `${sp.posterHeadline} — 該当ファイル一覧`,
          badge: `COLLECTION // ${sp.list.length} CASES`,
          cards: sp.list.slice(0, 6).map((c) => ({
            code: c.code,
            year: `${c.year}年`,
            title: c.title,
            location: c.region === "japan" ? c.location.split("（")[0] : c.country,
            status: c.status,
            statusLabel: c.statusLabel,
            note: c.reward ? "報奨・懸賞対象" : c.categoryLabel,
          })),
        },
      },
      {
        hudLabel: "横断ポイント",
        lines: sp.insight2Lines,
        visual: {
          kind: "timeline",
          heading: `${sp.posterHeadline} — 時系列で見る流れ`,
          badge: "CROSS-CASE TIMELINE",
          status: sp.list.some((c) => c.status === "active") ? "active" : "historical",
          items: [...sp.list]
            .sort((a, b) => a.year - b.year)
            .slice(0, 5)
            .map((c) => ({
              date: `${c.year}年`,
              text: `${c.title}（${c.location.split("（")[0]}）`,
            })),
        },
      },
    ],
    outro: {
      hudLabel: "まとめ",
      headline: `${sp.posterHeadline} — まとめ`,
      points: [
        `対象件数：全${sp.list.length}事件（日本${sp.list.filter((c) => c.region === "japan").length}・世界${sp.list.filter((c) => c.region === "world").length}）`,
        "事件一覧フィルターで該当事件だけを即座に絞り込み可能",
        "各カードの詳細ファイルから個別解説動画と公式窓口を確認",
      ],
      footerNote: "未解決事件アーカイブ テーマ特集",
      lines: [{ text: sp.outroLine }],
    },
  }));
}

function buildOverviewVideo(japanCases, worldCases, totalCount) {
  const all = [...japanCases, ...worldCases];
  const activeCount = all.filter((c) => c.status === "active").length;
  const jpRewardCount = japanCases.filter((c) => c.reward).length;

  return {
    id: "overview-archive",
    group: "overview",
    section: "hero",
    targetId: "top",
    categoryLabel: "総合案内",
    code: "ARCHIVE-00",
    title: "未解決事件アーカイブ 全体ガイド — 日本14件・世界10件の記録室",
    posterHeadline: "未解決事件アーカイブ",
    posterSub: `日本14件・世界10件と全${totalCount}本の解説動画で辿る公的記録室`,
    summary: "公的捜査資料と歴史記録に基づき、日本と世界の24事件を時系列・遺留品・核心の謎・発生マップ・公式情報提供窓口で整理したアーカイブの案内動画。",
    topics: ["総合案内", "全24事件", `解説動画${totalCount}本`],
    bgmKey: "Dm",
    theme: { bg1: "#141210", bg2: "#241917", accent: "#D4534E", brass: "#D4B06A", stamp: "#E05252" },
    intro: {
      hudLabel: "全体案内",
      lines: [
        { text: "記憶を風化させない、未解決事件アーカイブへようこそ。" },
        { text: "公的捜査資料と歴史記録をもとに、日本14件・世界10件の計24事件を客観的に整理しています。" },
      ],
      visual: {
        kind: "dossier-cover",
        kicker: "THE COLD CASE ARCHIVE // EDITION 1872–2026",
        headline: "未解決事件アーカイブ — 全24事件の記録室",
        subline: "確認された事実関係・時系列・遺留品・核心の謎・公式情報提供窓口を整理。憶測や私人の実名公開を排した客観アーカイブ。",
        stampText: "全24事件収録",
        stampTone: "active",
        stats: [
          { label: "収録事件", val: "24件" },
          { label: "捜査継続中", val: `${activeCount}件` },
          { label: "解説動画", val: `${totalCount}本` },
        ],
      },
    },
    insights: [
      {
        hudLabel: "4つの視点",
        lines: [
          { text: "各事件ファイルでは時系列・遺留品・残された謎を整理し、個人考察メモも保存できます。" },
          { text: "さらに1872年からの年代別年表と、東京拡大枠付きの日本・世界発生マップを備えています。" },
        ],
        visual: {
          kind: "evidence",
          heading: "アーカイブの4つの主要コンテンツ",
          badge: "ARCHIVE STRUCTURE",
          status: "active",
          keywords: ["多軸検索", "詳細ファイル", "時系列年表", "発生マップ"],
          items: [
            { tag: "SEC 01", text: "事件ファイル一覧（24件）：地域・捜査状況・報奨金・種別・キーワードで即座に検索。" },
            { tag: "SEC 02", text: "年代別・時系列年表（1872年〜現在）：5つの時代と公訴時効廃止など5つの節目を統合。" },
            { tag: "SEC 03", text: "日本・世界 発生マップ：東京エリア拡大図付きSVG地図で事件の地理分布を把握。" },
            { tag: "SEC 04", text: "法制度・科学捜査・公式窓口：警察庁・各都道府県警・FBIの正規情報提供窓口へ直結。" },
          ],
        },
      },
      {
        hudLabel: `全${totalCount}本の動画`,
        lines: [
          { text: `本サイトでは全24事件の個別解説に加え、遺留品や年表・マップ解説など全${totalCount}本の動画を収録。` },
          { text: `現在も捜査が続く${activeCount}件と報奨金対象${jpRewardCount}件の公式窓口もすぐ確認できます。` },
        ],
        visual: {
          kind: "comparison",
          heading: `全${totalCount}本の解説動画ライブラリ構成`,
          badge: "VIDEO DOSSIER LIBRARY",
          left: {
            title: "個別事件＆物証（34本）",
            tone: "active",
            items: ["日本の未解決事件 全14本", "世界の未解決事件 全10本", "遺留品・暗号・証拠ファイル 10本"],
          },
          right: {
            title: "時代・マップ・制度・特集（28本）",
            tone: "historical",
            items: ["総合案内1本 ＋ 時代別5本 ＋ 歴史的節目5本", "発生マップ5本 ＋ 法制度・科学捜査4本", "報奨金・状況・種別クロス特集 8本"],
          },
        },
      },
    ],
    outro: {
      hudLabel: "まとめ",
      headline: "アーカイブの活用ポイント",
      points: [
        "日本14件・世界10件の公的公開情報を客観的に閲覧",
        `全${totalCount}本の音声・字幕付きHD動画で各事件と背景を把握`,
        "捜査継続中の事件は公式情報提供窓口へ直接アクセス可能",
      ],
      footerNote: "未解決事件アーカイブ — THE COLD CASE ARCHIVE",
      lines: [{ text: "気になる事件ファイルや解説動画から、ぜひ記録室の探索を始めてみてください。" }],
    },
  };
}

function main() {
  const { japan, world, all } = loadCases();
  const allById = Object.fromEntries(all.map((c) => [c.id, c]));

  const japanVideos = japan.map((c, i) => buildCaseVideo(c, i));
  const worldVideos = world.map((c, i) => buildCaseVideo(c, japan.length + i));
  const clueVideos = buildClueSpotlights(allById);
  const eraVideos = buildEraVideos(all);
  const milestoneVideos = buildMilestoneVideos();
  const mapVideos = buildMapVideos(japan, world);
  const knowledgeVideos = buildKnowledgeVideos();
  const topicVideos = buildTopicVideos(all);

  const totalCount =
    1 +
    japanVideos.length +
    worldVideos.length +
    clueVideos.length +
    eraVideos.length +
    milestoneVideos.length +
    mapVideos.length +
    knowledgeVideos.length +
    topicVideos.length;

  const overviewVideo = buildOverviewVideo(japan, world, totalCount);

  const entries = [
    overviewVideo,
    ...japanVideos,
    ...worldVideos,
    ...clueVideos,
    ...eraVideos,
    ...milestoneVideos,
    ...mapVideos,
    ...knowledgeVideos,
    ...topicVideos,
  ];

  // Validate unique IDs
  const ids = new Set();
  for (const e of entries) {
    if (ids.has(e.id)) throw new Error(`Duplicate video id: ${e.id}`);
    ids.add(e.id);
  }

  const outPath = path.join(__dirname, "video-scripts.json");
  fs.writeFileSync(outPath, JSON.stringify(entries, null, 2) + "\n", "utf8");

  const counts = {};
  for (const e of entries) counts[e.group] = (counts[e.group] || 0) + 1;
  console.log(`Generated ${entries.length} video scripts -> ${path.relative(ROOT, outPath)}`);
  console.log("Breakdown:", counts);
}

main();
