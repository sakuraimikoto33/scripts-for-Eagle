// ==UserScript==
// @name                    Save Pixiv Pictures to Eagle
// @name:zh                 下载Pixiv图片到Eagle
// @name:zh-CN              下载Pixiv图片到Eagle
// @description             Collect pictures in pixiv to eagle.
// @description:zh-CN       可通过油猴插件提供的按键修改部分功能设置。在Pixiv上添加可以导入图片到Eagle的下载按钮，默认保存所有标签以及标签翻译，以创作者名创建文件夹保存，能力有限暂无法处理动图。首页、排行榜、关注用户新作品页、收藏页添加下载按钮，添加复选框。自动将用户id添加进文件夹注释，同名文件夹注释中不存在id则更新注释添加id，尽量避免添加进同名不同id文件夹中。可批量下载全部作品和收藏。
// @description:zh          可通过油猴插件提供的按键修改部分功能设置。在Pixiv上添加可以导入图片到Eagle的下载按钮，默认保存所有标签以及标签翻译，以创作者名创建文件夹保存，能力有限暂无法处理动图。首页、排行榜、关注用户新作品页、收藏页添加下载按钮，添加复选框。自动将用户id添加进文件夹注释，同名文件夹注释中不存在id则更新注释添加id，尽量避免添加进同名不同id文件夹中。可批量下载全部作品和收藏。

// @namespace               https://github.com/sakuraimikoto33/scripts-for-Eagle
// @downloadURL             https://github.com/sakuraimikoto33/scripts-for-Eagle/raw/main/Save%20Pixiv%20pictures%20to%20Eagle.user.js
// @updateURL               https://github.com/sakuraimikoto33/scripts-for-Eagle/raw/main/Save%20Pixiv%20pictures%20to%20Eagle.user.js
// @icon                    https://www.pixiv.net/favicon.ico
// @version                 0.8.0
// @author                  miracleXL
// @match                   https://www.pixiv.net/*
// @connect                 localhost
// @connect                 www.pixiv.net
// @grant                   GM_xmlhttpRequest
// @grant                   GM_registerMenuCommand
// @grant                   GM_setValue
// @grant                   GM_getValue
// @grant                   GM_addElement
// @require                 https://code.jquery.com/jquery-3.5.1.min.js
// ==/UserScript==

// デフォルト設定値（初回起動時のみ使用。以降はTampermonkeyの「設定」メニューから保存された値が優先されます）
const PATT = / *[@＠◆■◇☆⭐️🌟🦇💎🔞🍅🌱🐻🍬：:\\\/].*/; // 著者名の冗長な接尾辞を処理する正規表現
const SAVE_TAGS = true; // タグを保存するかどうか
const TAG_AUTHOR = true; // タグに著者名を追加するかどうか
const TAG_TRANSLATION = 0; // タグ翻訳の扱い（0：元タグのみ / 1：翻訳タグのみ / 2：両方保存）
const SET_MODIFICATION_TIME = false; // 画像の投稿日時をEagleの「追加日」として使用するかどうか
const ADD_TO_FAVOR = false; // ダウンロードと同時に「いいね！」＋ブックマークするかどうか
const DL_Multiple = true; // 一覧から一括ダウンロードする際、複数ページ作品の全ページをダウンロードするかどうか
const CREATE_SUBFOLDER = true; // 複数ページ作品をダウンロードする際、作品タイトルのサブフォルダを作成するかどうか
const SEARCH_DIR_NAME = ""; // 新規フォルダ作成時の親フォルダ名（空欄ならルート直下に作成）
const SEARCH_DIR_ID = ""; // 親フォルダID（指定時はSEARCH_DIR_NAMEより優先）
const DIR_NAME_FORMATER = "${authorName}"; // 新規フォルダ名のフォーマット（利用可能変数：${authorName}, ${pid}）
const USE_CHECK_BOX = true; // true：各サムネイルにチェックボックス＋一覧上部に一括DLボタンを表示 / false：各サムネイルに個別DLアイコンを表示
const WAIT_TIME = 1000; // 一括ダウンロード時のリクエスト間隔（ms）

// 保存済み設定の読み込み
var patt = new RegExp(GM_getValue("patt", PATT.source));
var saveTags = GM_getValue("saveTags", SAVE_TAGS);
var tagAuthor = GM_getValue("tagAuthor", TAG_AUTHOR);
var tagTranslation = GM_getValue("tagTranslation", TAG_TRANSLATION);
var setModificationTime = GM_getValue("setModificationTime", SET_MODIFICATION_TIME);
var addToFavor = GM_getValue("addToFavor", ADD_TO_FAVOR);
var DLMultiple = GM_getValue("DLMultiple", DL_Multiple);
var createSubfolder = GM_getValue("createSubfolder", CREATE_SUBFOLDER);
var searchDirName = GM_getValue("searchDirName", SEARCH_DIR_NAME);
var searchDirId = GM_getValue("searchDirId", SEARCH_DIR_ID);
var dirNameFormater = GM_getValue("dirNameFormater", DIR_NAME_FORMATER);
var useCheckbox = GM_getValue("useCheckbox", USE_CHECK_BOX);
var waitTime = GM_getValue("waitTime", WAIT_TIME);

// 正規表現の保存破損対策
if (patt.source === "[object Object]") {
    patt = new RegExp(PATT);
    GM_setValue("patt", patt.source);
}

// Eagle API機能対応ビルド番号
const edit_folder_info = 20210401; // フォルダ情報更新対応build
const create_child_folder = 20210806; // サブフォルダ作成対応build

// 構造・属性ベースの汎用セレクタ定数（Pixivの自動生成クラス sc-* / style_* に非依存）
const SHOW_ALL = "a[href$='/artworks'], a[href$='/illustrations']";
const FIRST_PAGE = "nav a[href*='p=1']:first";
const NEXT_PAGE = "nav a[href*='p=']:last";
const MANGA_SRC = "a[data-page][href*='/img-original/']";
const POST_DATETIME = "main figcaption time[datetime], time[datetime]";

// Pixiv画像取得用ヘッダー
const HEADERS = {
    "referer": "https://www.pixiv.net/",
    "sec-fetch-dest": "image",
    "sec-fetch-mode": "no-cors",
    "sec-fetch-site": "cross-site",
};

// Eagle ローカルAPIエンドポイント
const EAGLE_SERVER_URL = "http://localhost:41595";
const EAGLE_APP_INFO_URL = `${EAGLE_SERVER_URL}/api/application/info`;
const EAGLE_IMPORT_API_URL = `${EAGLE_SERVER_URL}/api/item/addFromURL`;
const EAGLE_IMPORT_API_URLS = `${EAGLE_SERVER_URL}/api/item/addFromURLs`;
const EAGLE_CREATE_FOLDER_API_URL = `${EAGLE_SERVER_URL}/api/folder/create`;
const EAGLE_UPDATE_FOLDER_API_URL = `${EAGLE_SERVER_URL}/api/folder/update`;
const EAGLE_GET_FOLDERS_API_URL = `${EAGLE_SERVER_URL}/api/folder/list`;

// グローバル状態
var folders = [];
var folders_need_create = []; // [{author, pid}]
var download_list = []; // [{url, allPage}]
var data_list = {}; // {url: [{item, author, authorId}]}
var build_ver = ""; // Eagle build version
var run_mode = "else"; // "else" || "image" || "multi_images" || "manga" || "ugoira"

// ダークモード判定（html[data-theme] 属性＋背景輝度フォールバック、クラス非依存）
function isDarkMode() {
    const themeAttr = document.documentElement.getAttribute("data-theme") || (document.body && document.body.getAttribute("data-theme"));
    if (themeAttr === "dark") return true;
    if (themeAttr === "light") return false;
    const bg = window.getComputedStyle(document.body || document.documentElement).backgroundColor || "";
    const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) {
        const lum = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
        return lum < 0.4;
    }
    return false;
}

const config_div = createConfigPage();
const sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay));

(function () {
    'use strict';

    if (location.href.indexOf("pixiv.net") === -1) {
        return;
    }

    // =========================================================================
    // 第1層：URL・テキスト整形・Pixiv公式JSON API（クラス非依存のデータ取得層）
    // =========================================================================

    const illustCache = new Map(); // illustId -> Promise<object>
    const pagesCache = new Map();  // illustId -> Promise<string[]>

    // ルートパスから言語プレフィックス（/en, /ja, /zh-tw 等）を除去して正規化
    function getNormalizedPathname(pathname = location.pathname) {
        return String(pathname || "").replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, "");
    }

    // URLまたはパスから作品IDを抽出
    function extractIllustId(url) {
        if (!url) return null;
        const m = String(url).match(/\/artworks\/(\d+)/) || String(url).match(/[?&]illust_id=(\d+)/);
        return m ? m[1] : null;
    }

    // 作品URLを正規化（言語プレフィックスや #1 等のハッシュを統一）
    function normalizeArtworkUrl(href) {
        if (!href) return "";
        const id = extractIllustId(href);
        if (id) {
            return `https://www.pixiv.net/artworks/${id}`;
        }
        try {
            const u = new URL(href, location.origin);
            u.hash = "";
            return u.href;
        } catch (e) {
            return href;
        }
    }

    // Pixiv UIの表示言語コードを取得（翻訳タグ取得用）
    function getPixivLangParam() {
        const raw = (document.documentElement.getAttribute("lang") || "ja").toLowerCase();
        if (raw.startsWith("zh-tw") || raw.startsWith("zh-hk")) return "zh_tw";
        if (raw.startsWith("zh")) return "zh";
        if (raw.startsWith("en")) return "en";
        if (raw.startsWith("ko")) return "ko";
        return "ja";
    }

    // Pixivの説明文HTMLから短縮リンクを完全URLへ展開し、改行を維持したプレーンテキストに変換
    function htmlToPlainText(htmlStr) {
        if (!htmlStr) return "";
        let processed = String(htmlStr)
            .replace(/<br\s*\/?>/gi, "\n")
            // <a href="https://twitter.com/xxx">twitter/xxx</a> 等を完全URLへ展開
            .replace(/<a\b[^>]*href=["'](https?:\/\/(?:www\.)?(?:twitter|x)\.com\/[^"']+)["'][^>]*>\s*(?:twitter|x)\/[^<]+<\/a>/gi, "$1")
            // <a href="/artworks/12345">illust/12345</a> 等を完全URLへ展開
            .replace(/<a\b[^>]*href=["'](?:https?:\/\/www\.pixiv\.net)?(\/artworks\/\d+)["'][^>]*>\s*illust\/\d+\s*<\/a>/gi, "https://www.pixiv.net$1")
            // <a href="/users/12345">user/12345</a> 等を完全URLへ展開
            .replace(/<a\b[^>]*href=["'](?:https?:\/\/www\.pixiv\.net)?(\/users\/\d+)["'][^>]*>\s*user\/\d+\s*<\/a>/gi, "https://www.pixiv.net$1");
        const temp = document.createElement("div");
        temp.innerHTML = processed;
        return (temp.textContent || "").trim();
    }

    function elementToPlainText(el) {
        if (!el) return "";
        return htmlToPlainText(el.innerHTML);
    }

    // 429リトライ付きの同一オリジンJSON取得
    async function fetchPixivJson(url, retries = 1) {
        for (let attempt = 0; attempt <= retries; attempt++) {
            const resp = await fetch(url, {
                credentials: "same-origin",
                headers: { "accept": "application/json" }
            });
            if (resp.status === 429 && attempt < retries) {
                await sleep(Math.max(waitTime, 1500) * (attempt + 1));
                continue;
            }
            if (!resp.ok) {
                throw new Error(`HTTP ${resp.status} fetching ${url}`);
            }
            const json = await resp.json();
            if (json.error || json.body === undefined || json.body === null) {
                throw new Error(json.message || `Invalid JSON body from ${url}`);
            }
            return json.body;
        }
    }

    // Pixiv公式AJAX APIから作品メタデータを取得（作品ID単位でキャッシュ）
    function fetchPixivIllustAjax(illustId) {
        const key = String(illustId);
        if (!illustCache.has(key)) {
            const lang = getPixivLangParam();
            const p = fetchPixivJson(`https://www.pixiv.net/ajax/illust/${key}?lang=${encodeURIComponent(lang)}`).catch((err) => {
                illustCache.delete(key);
                throw err;
            });
            illustCache.set(key, p);
        }
        return illustCache.get(key);
    }

    // Pixiv公式AJAX APIから全ページの原寸URL一覧を取得（作品ID単位でキャッシュ）
    function fetchPixivIllustPagesAjax(illustId) {
        const key = String(illustId);
        if (!pagesCache.has(key)) {
            const lang = getPixivLangParam();
            const p = fetchPixivJson(`https://www.pixiv.net/ajax/illust/${key}/pages?lang=${encodeURIComponent(lang)}`)
                .then((body) => {
                    if (!Array.isArray(body)) {
                        throw new Error("Invalid pages array from /ajax/illust/pages");
                    }
                    return body.map((page) => page.urls && page.urls.original).filter(Boolean);
                })
                .catch((err) => {
                    pagesCache.delete(key);
                    throw err;
                });
            pagesCache.set(key, p);
        }
        return pagesCache.get(key);
    }

    // 著者名の整形（UIバッジ・PATT正規表現・末尾ステータスの除去）
    function authorTrim(author) {
        if (!author) return "";
        author = String(author).replace(/\s*(?:リクエスト募集中|リクエストお休み中)$/, "");
        let test = author.match(patt);
        if (test && test.length === 1) {
            let tmp = author.replace(test[0], "");
            author = tmp === "" ? author : tmp;
        }
        author = author.replace(/\s*(?:リクエスト募集中|リクエストお休み中|接稿中)$/, "");
        return author.trim();
    }

    // APIレスポンスからEagle用タグ配列を構築（重複排除付き）
    function extractTagsFromIllustData(illustData, author) {
        const tagSet = new Set();
        const addTag = (t) => {
            const clean = String(t || "").trim();
            if (clean) tagSet.add(clean);
        };
        if (saveTags && illustData && illustData.tags && Array.isArray(illustData.tags.tags)) {
            for (const tagObj of illustData.tags.tags) {
                const rawTag = tagObj.tag;
                const transValues = tagObj.translation ? Object.values(tagObj.translation).filter(Boolean) : [];
                if (transValues.length > 0) {
                    if (tagTranslation != 1) {
                        addTag(rawTag);
                    }
                    if (tagTranslation != 0) {
                        for (const trans of transValues) {
                            addTag(trans);
                        }
                    }
                } else {
                    addTag(rawTag);
                }
            }
        }
        if (tagAuthor && author) {
            addTag(author);
        }
        return Array.from(tagSet);
    }

    // APIレスポンスから正規化済み作品メタデータを抽出
    function normalizeIllustMetadata(illustData, fallbackIllustId) {
        const rawTitle = (illustData.illustTitle ?? illustData.title ?? "").trim();
        const name = rawTitle !== "" ? rawTitle : String(illustData.illustId || fallbackIllustId || "");
        const annotation = htmlToPlainText(illustData.description ?? illustData.illustComment ?? "");
        const author = authorTrim(illustData.userName || illustData.userAccount || "");
        const authorId = String(illustData.userId || "");
        const tags = extractTagsFromIllustData(illustData, author);
        let modificationTime = null;
        const dateStr = illustData.createDate || illustData.uploadDate;
        if (setModificationTime && dateStr) {
            const parsed = Date.parse(dateStr);
            if (!Number.isNaN(parsed)) modificationTime = parsed;
        }
        return { name, annotation, tags, author, id: authorId, modificationTime };
    }

    // =========================================================================
    // 第2層：クラス非依存の構造・ARIA・SVG特徴量ベースのDOM検出＆UIスタイル層
    // =========================================================================

    // 作品詳細ページのダウンロードボタン用スタイルシートを注入（ピル形状・途中改行防止・ダークモード対応）
    function ensureArtworkButtonStyles() {
        if (document.getElementById("eagle-pixiv-artwork-btn-style")) return;
        const style = document.createElement("style");
        style.id = "eagle-pixiv-artwork-btn-style";
        style.textContent = `
            .eagle-artwork-btn-wrap {
                margin-right: 16px !important;
                display: inline-flex !important;
                align-items: center !important;
                flex: 0 0 auto !important;
                flex-shrink: 0 !important;
            }
            .eagle-artwork-dl-btn {
                appearance: none;
                -webkit-appearance: none;
                box-sizing: border-box !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 6px !important;
                height: 32px !important;
                width: auto !important;
                min-width: max-content !important;
                padding: 0 16px !important;
                border-radius: 9999px !important;
                border: 1px solid rgba(0, 0, 0, 0.14) !important;
                background-color: rgba(0, 0, 0, 0.05) !important;
                color: #1f1f1f !important;
                font-family: inherit !important;
                font-size: 12px !important;
                font-weight: 700 !important;
                line-height: 1 !important;
                white-space: nowrap !important;
                word-break: keep-all !important;
                overflow-wrap: normal !important;
                flex: 0 0 auto !important;
                flex-shrink: 0 !important;
                cursor: pointer !important;
                user-select: none !important;
                transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.1s ease !important;
            }
            .eagle-artwork-dl-btn:hover {
                background-color: rgba(0, 0, 0, 0.10) !important;
                border-color: rgba(0, 0, 0, 0.24) !important;
            }
            .eagle-artwork-dl-btn:active {
                transform: translateY(1px);
            }
            html[data-theme="dark"] .eagle-artwork-dl-btn,
            body[data-theme="dark"] .eagle-artwork-dl-btn,
            .eagle-artwork-dl-btn.eagle-dark {
                border-color: rgba(255, 255, 255, 0.22) !important;
                background-color: rgba(255, 255, 255, 0.10) !important;
                color: #f5f5f5 !important;
            }
            html[data-theme="dark"] .eagle-artwork-dl-btn:hover,
            body[data-theme="dark"] .eagle-artwork-dl-btn:hover,
            .eagle-artwork-dl-btn.eagle-dark:hover {
                background-color: rgba(255, 255, 255, 0.18) !important;
                border-color: rgba(255, 255, 255, 0.34) !important;
            }
            .eagle-artwork-dl-btn.eagle-downloaded {
                color: #0096fa !important;
                border-color: #0096fa !important;
                background-color: rgba(0, 150, 250, 0.10) !important;
            }
            html[data-theme="dark"] .eagle-artwork-dl-btn.eagle-downloaded,
            body[data-theme="dark"] .eagle-artwork-dl-btn.eagle-downloaded,
            .eagle-artwork-dl-btn.eagle-dark.eagle-downloaded {
                color: #3ea8ff !important;
                border-color: #3ea8ff !important;
                background-color: rgba(0, 150, 250, 0.18) !important;
            }
            .eagle-artwork-dl-btn > span {
                display: inline-block !important;
                white-space: nowrap !important;
                word-break: keep-all !important;
                line-height: 1 !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    // 作品詳細ページのメインfigure（一覧ページのアイコンfigureやリンク内サムネイルfigureは除外）
    function getMainArtworkFigure() {
        const path = getNormalizedPathname();
        if (!/^\/artworks\/\d+/.test(path)) return null;
        const main = document.querySelector("main");
        if (!main) return null;
        const figures = main.querySelectorAll("figure");
        for (let i = 0; i < figures.length; i++) {
            if (!figures[i].closest("a, button, aside, [role='img']")) {
                return figures[i];
            }
        }
        return null;
    }

    // ボタン要素の役割をクラス非依存（ARIA＋SVG特徴＋ラベル有無）で判定
    function classifyToolbarControl(wrapper) {
        if (!wrapper || wrapper.classList.contains("eagle-artwork-btn-wrap")) return "eagle";
        const bmkLink = wrapper.tagName === "A" && (wrapper.getAttribute("href") || "").includes("bookmark_add.php")
            ? wrapper
            : wrapper.querySelector("a[href*='bookmark_add.php']");
        if (bmkLink) return "bookmark";
        const btn = wrapper.tagName === "BUTTON" ? wrapper : wrapper.querySelector("button");
        if (!btn || btn.classList.contains("eagle-artwork-dl-btn")) return "none";
        if (btn.getAttribute("aria-haspopup") === "true") return "menu";
        const svg = btn.querySelector("svg");
        const span = btn.querySelector("span");
        const hasLabel = Boolean(span && span.textContent.trim() !== "");
        if (svg && hasLabel) return "like";
        if (svg && svg.getAttribute("viewBox") === "0 0 12 12") return "like";
        if (svg && !hasLabel && (svg.querySelector("mask") || svg.getAttribute("viewBox") === "0 0 32 32")) return "bookmark";
        return svg ? "other" : "none";
    }

    // 作品詳細ページのアクションバー（いいね・ブックマーク・共有の行）を構造特徴のみで取得（<section> / <div> 両対応）
    function getArtworkToolbar() {
        const main = document.querySelector("main");
        if (!main) return null;
        const figure = getMainArtworkFigure();
        const figcaption = main.querySelector("figcaption");
        const candidates = main.querySelectorAll("section, div");
        for (let i = 0; i < candidates.length; i++) {
            const el = candidates[i];
            if (figure && (el.contains(figure) || !(figure.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING))) {
                continue;
            }
            if (figcaption && !(el.compareDocumentPosition(figcaption) & Node.DOCUMENT_POSITION_FOLLOWING)) {
                continue;
            }
            const children = el.children;
            if (children.length < 2 || children.length > 8) continue;
            let hasLikeOrBookmark = false;
            let controlCount = 0;
            for (let j = 0; j < children.length; j++) {
                const role = classifyToolbarControl(children[j]);
                if (role === "eagle") return el;
                if (role !== "none") controlCount++;
                if (role === "like" || role === "bookmark") hasLikeOrBookmark = true;
            }
            if (hasLikeOrBookmark && controlCount >= 2) {
                return el;
            }
        }
        return null;
    }

    // 作品詳細ページの「すべてを見る / 作品を読む」展開ボタンを構造検索で取得
    function getShowAllButton() {
        const toolbar = getArtworkToolbar();
        const main = document.querySelector("main");
        const figcaption = main ? main.querySelector("figcaption") : null;
        let cur = toolbar ? toolbar.parentElement : null;
        for (let depth = 0; depth < 3 && cur && cur !== main; depth++) {
            if (figcaption && cur.contains(figcaption)) break;
            const children = cur.children;
            for (let i = 0; i < children.length; i++) {
                const ch = children[i];
                if (toolbar && (ch === toolbar || ch.contains(toolbar))) continue;
                if (ch.tagName === "BUTTON") return ch;
                const innerBtn = ch.querySelector ? ch.querySelector("button") : null;
                if (innerBtn && (!toolbar || !toolbar.contains(innerBtn)) && (innerBtn.textContent || "").trim() !== "") {
                    return innerBtn;
                }
            }
            cur = cur.parentElement;
        }
        return null;
    }

    // 「作品を読む」（マンガモード）ボタンかどうか判定（API未取得時のフォールバック用）
    function isMangaExpandButton(btn) {
        if (!btn) return false;
        const text = (btn.textContent || "").trim();
        if (text === "すべてを見る" || text === "查看全部" || text === "Show all" || text === "모두 보기") {
            return false;
        }
        if (text === "作品を読む" || text === "阅读作品" || text === "閱讀作品" || text === "작품 읽기" || /^read\b/i.test(text)) {
            return true;
        }
        return text.includes("読") || text.includes("读");
    }

    // うごイラ判定（API未取得時のフォールバック用）
    function isUgoiraArtworkDom() {
        const fig = getMainArtworkFigure();
        return Boolean(fig && fig.querySelector("canvas"));
    }

    // URLまたは画像srcから 0始まりのページ番号（_p0, _p1...）を抽出
    function extractPageIndexFromUrl(urlStr, illustId) {
        if (!urlStr) return null;
        if (illustId) {
            const specific = String(urlStr).match(new RegExp(`${illustId}_p(\\d+)\\b`));
            if (specific) return Number(specific[1]);
        }
        const generic = String(urlStr).match(/_p(\d+)(?:_|\.[a-zA-Z0-9]+|$)/);
        return generic ? Number(generic[1]) : null;
    }

    // 作品詳細ページのメインfigure内から各ページの要素一覧を取得（<a>リンク有無の両方に対応）
    function getArtworkPageTargets(illustId) {
        const fig = getMainArtworkFigure();
        if (!fig) return [];
        const origLinks = Array.from(fig.querySelectorAll("a[href*='/img-original/']:not([data-page])"));
        if (origLinks.length > 0) {
            return origLinks.map((a, idx) => {
                const pIdx = extractPageIndexFromUrl(a.getAttribute("href"), illustId);
                return { element: a, originalUrl: a.href, pageIndex: pIdx !== null ? pIdx : idx };
            });
        }
        const imgs = Array.from(fig.querySelectorAll("img[src*='pximg.net']"));
        const pageImgs = imgs.filter((img) => extractPageIndexFromUrl(img.getAttribute("src"), illustId) !== null);
        return pageImgs.map((img, idx) => {
            const pIdx = extractPageIndexFromUrl(img.getAttribute("src"), illustId);
            const anchor = img.closest("a[href*='/img-original/']");
            return {
                element: anchor || img,
                originalUrl: anchor ? anchor.href : "",
                pageIndex: pIdx !== null ? pIdx : idx
            };
        });
    }

    // 自動いいね＋ブックマーク（ADD_TO_FAVOR有効時、クラス非依存）
    function triggerAutoFavor(toolbar) {
        if (!addToFavor) return;
        try {
            const root = toolbar || getArtworkToolbar();
            if (!root) return;
            const buttons = root.querySelectorAll("button:not(.eagle-artwork-dl-btn)");
            let likeBtn = null;
            let bmkBtn = null;
            for (let i = 0; i < buttons.length; i++) {
                const btn = buttons[i];
                if (btn.closest(".eagle-artwork-btn-wrap")) continue;
                const role = classifyToolbarControl(btn);
                if (role === "like" && !likeBtn) likeBtn = btn;
                if (role === "bookmark" && !bmkBtn) bmkBtn = btn;
            }
            if (likeBtn) likeBtn.click();
            if (bmkBtn) bmkBtn.click();
        } catch (e) {}
    }

    // サムネイル用リンクかどうか判定（タイトル文字列リンクやメイン作品画像は除外）
    function isArtworkThumbnailLink(a) {
        if (!a || a.tagName !== "A") return false;
        const href = a.getAttribute("href") || "";
        if (!/\/artworks\/\d+/.test(href)) return false;
        const mainFig = getMainArtworkFigure();
        if (mainFig && mainFig.contains(a)) return false;
        if (!a.querySelector("img, figure")) return false;
        return true;
    }

    // サムネイルリンクからチェックボックス／個別DLボタンを配置する親ボックスを解決（クラス非依存）
    function resolveThumbnailBox(a) {
        const parent = a.parentElement;
        if (parent) {
            const allLinks = parent.querySelectorAll("a[href*='/artworks/']");
            const distinctIds = new Set();
            for (let i = 0; i < allLinks.length; i++) {
                if (isArtworkThumbnailLink(allLinks[i])) {
                    const id = extractIllustId(allLinks[i].getAttribute("href") || "");
                    distinctIds.add(id || String(i));
                }
            }
            if (distinctIds.size === 1) return parent;
        }
        return a;
    }

    // サムネイル内のミニブックマークボタン配置先を構造検出（個別DLアイコンモード用）
    function findThumbnailActionAnchor(box) {
        const explicit = box.querySelector("[data-ga4-label='bookmark_button']");
        if (explicit) return explicit;
        const buttons = box.querySelectorAll("button");
        for (let i = 0; i < buttons.length; i++) {
            const btn = buttons[i];
            if (btn.classList.contains("dl_to_eagle")) continue;
            if (btn.getAttribute("aria-haspopup") === "true") continue;
            const svg = btn.querySelector("svg");
            if (svg && (svg.getAttribute("viewBox") === "0 0 32 32" || svg.querySelector("mask") || svg.querySelector("path"))) {
                return btn;
            }
        }
        return null;
    }

    // チェックボックスまたはボタン要素から対応する作品URLを取得
    function resolveArtworkUrlFromControl(el) {
        if (!el) return "";
        if (el.dataset && el.dataset.artworkUrl) {
            return normalizeArtworkUrl(el.dataset.artworkUrl);
        }
        const mainFig = getMainArtworkFigure();
        if (mainFig && mainFig.contains(el)) {
            const next = el.parentElement ? el.parentElement.nextElementSibling : null;
            if (next && next.href) return next.href;
        }
        let cur = el.parentElement;
        while (cur && cur !== document.body) {
            if (cur.tagName === "A" && /\/artworks\/\d+/.test(cur.getAttribute("href") || "")) {
                return normalizeArtworkUrl(cur.href || cur.getAttribute("href"));
            }
            const nextSib = cur.nextElementSibling;
            if (nextSib) {
                if (nextSib.tagName === "A" && /\/artworks\/\d+/.test(nextSib.getAttribute("href") || "")) {
                    return normalizeArtworkUrl(nextSib.href || nextSib.getAttribute("href"));
                }
                const innerA = nextSib.querySelector ? nextSib.querySelector("a[href*='/artworks/']") : null;
                if (innerA) {
                    return normalizeArtworkUrl(innerA.href || innerA.getAttribute("href"));
                }
            }
            const linkInBox = cur.querySelector ? cur.querySelector("a[href*='/artworks/']") : null;
            if (linkInBox) {
                return normalizeArtworkUrl(linkInBox.href || linkInBox.getAttribute("href"));
            }
            cur = cur.parentElement;
        }
        return "";
    }

    // DOMからの予備メタデータ取得（API通信が万が一失敗した場合のクラス非依存フォールバック）
    function getCommonInfoFromDom(fallbackIllustId) {
        const titleEl = document.querySelector("main figcaption h1") || document.querySelector("main h1");
        const rawTitle = titleEl ? (titleEl.textContent || "").trim() : "";
        const name = rawTitle || String(fallbackIllustId || document.title || "");

        const annotationElement = document.querySelector("main figcaption [id^='expandable-paragraph-']") || document.querySelector("main figcaption p");
        const annotation = annotationElement ? elementToPlainText(annotationElement) : "";

        const tagSet = new Set();
        if (saveTags) {
            const tagItems = document.querySelectorAll("main figcaption footer ul > li, main figcaption ul > li");
            $(tagItems).each((_, elem) => {
                const links = $("a[href*='/tags/'], a", elem);
                links.each((i, tag) => {
                    if ((i === 0 && tagTranslation != 1) || (i === 1 && tagTranslation != 0)) {
                        const txt = (tag.textContent || "").replace(/^#/, "").trim();
                        if (txt) tagSet.add(txt);
                    }
                });
            });
        }

        let author = "";
        let id = "";
        const authorCandidates = document.querySelectorAll("aside h2 a[href*='/users/'], main h2 a[href*='/users/'], aside a[href*='/users/']");
        let avatarTitleFallback = "";
        for (let i = 0; i < authorCandidates.length; i++) {
            const link = authorCandidates[i];
            const matchedId = link.getAttribute("data-gtm-value") || ((link.getAttribute("href") || "").match(/\/users\/(\d+)/) || [])[1] || "";
            if (!id && matchedId) id = matchedId;
            const roleImg = link.querySelector("[role='img'][title]");
            if (roleImg) {
                if (!avatarTitleFallback) avatarTitleFallback = roleImg.getAttribute("title") || "";
                continue;
            }
            const firstDiv = link.querySelector("div");
            const txt = (firstDiv ? firstDiv.textContent : link.textContent || "").trim();
            if (txt) {
                author = txt;
                if (matchedId) id = matchedId;
                break;
            }
        }
        if (!author && avatarTitleFallback) {
            author = avatarTitleFallback;
        }
        author = authorTrim(author);
        if (tagAuthor && author) {
            tagSet.add(author);
        }

        let modificationTime = null;
        if (setModificationTime) {
            const dtAttr = $(POST_DATETIME).first().attr("datetime");
            if (dtAttr) {
                const parsed = Date.parse(dtAttr);
                if (!Number.isNaN(parsed)) modificationTime = parsed;
            }
        }

        return { name, annotation, tags: Array.from(tagSet), author, id, modificationTime };
    }

    // API優先＋DOM予備の統合メタデータ取得
    async function resolveArtworkMetadata(illustId) {
        try {
            const illustData = await fetchPixivIllustAjax(illustId);
            return normalizeIllustMetadata(illustData, illustId);
        } catch (e) {
            console.warn("APIからのメタデータ取得に失敗したため、DOM構造からフォールバック取得します:", e);
            return getCommonInfoFromDom(illustId);
        }
    }

    // =========================================================================
    // Eagle API 通信・フォルダ同期層（非同期競合修正・onerror/timeout完備）
    // =========================================================================

    function gmRequestEagle({ url, method = "GET", data = undefined, timeout = 10000 }) {
        return new Promise((resolve, reject) => {
            const opts = {
                url,
                method,
                timeout,
                redirect: "follow",
                onload: function (response) {
                    if (response.status >= 200 && response.status < 300) {
                        try {
                            resolve(JSON.parse(response.response));
                        } catch (err) {
                            resolve({ status: "success", raw: response.response });
                        }
                    } else {
                        reject(new Error(`Eagle HTTP ${response.status}`));
                    }
                },
                onerror: function (err) {
                    reject(err || new Error("Eagle connection refused"));
                },
                ontimeout: function () {
                    reject(new Error("Eagle request timeout"));
                }
            };
            if (data !== undefined) {
                opts.headers = { "Content-Type": "application/json" };
                opts.data = JSON.stringify(data);
            }
            GM_xmlhttpRequest(opts);
        });
    }

    let eagleInitPromise = null;
    async function ensureEagleReady({ silent = false, refreshFolders = false } = {}) {
        if (build_ver !== "" && Array.isArray(folders) && folders.length > 0 && !refreshFolders) {
            return true;
        }
        if (eagleInitPromise) {
            const ok = await eagleInitPromise;
            if (!ok && !silent) {
                alert("Eagleが起動しているか確認してください！");
            }
            return ok;
        }
        eagleInitPromise = (async () => {
            try {
                if (build_ver === "") {
                    const infoRes = await gmRequestEagle({ url: EAGLE_APP_INFO_URL, method: "GET" });
                    if (infoRes && infoRes.data && infoRes.data.buildVersion) {
                        build_ver = String(infoRes.data.buildVersion);
                    }
                }
                const folderRes = await gmRequestEagle({ url: EAGLE_GET_FOLDERS_API_URL, method: "GET" });
                if (folderRes && Array.isArray(folderRes.data)) {
                    folders = folderRes.data;
                }
                return build_ver !== "";
            } catch (e) {
                console.warn("Eagle接続確認失敗:", e);
                return false;
            } finally {
                eagleInitPromise = null;
            }
        })();
        const ready = await eagleInitPromise;
        if (!ready && !silent) {
            alert("Eagleが起動しているか確認してください！");
        }
        return ready;
    }

    // 初回バックグラウンド確認（閲覧のみの場合はアラートを出さない）
    ensureEagleReady({ silent: true });

    async function download(data) {
        if (!data) return false;
        try {
            await gmRequestEagle({ url: EAGLE_IMPORT_API_URL, method: "POST", data });
            return true;
        } catch (e) {
            console.error("Eagleへの単一インポート失敗:", e, data);
            alert("ダウンロードに失敗しました！Eagleが起動しているか確認してください。");
            return false;
        }
    }

    async function downloadAll(data) {
        if (!data || !Array.isArray(data.items) || data.items.length === 0) return false;
        try {
            await gmRequestEagle({ url: EAGLE_IMPORT_API_URLS, method: "POST", data });
            return true;
        } catch (e) {
            console.error("Eagleへの一括インポート失敗:", e, data);
            alert("ダウンロードに失敗しました！Eagleが起動しているか確認してください。");
            return false;
        }
    }

    // 指定したフォルダIDを持つ親フォルダをツリーから検索
    function findFolderNodeById(folderList, targetId) {
        if (!Array.isArray(folderList) || !targetId) return null;
        for (const f of folderList) {
            if (f.id === targetId) return f;
            if (Array.isArray(f.children) && f.children.length > 0) {
                const found = findFolderNodeById(f.children, targetId);
                if (found) return found;
            }
        }
        return null;
    }

    // Eagleフォルダ検索・自動作成（pid = {ユーザーID} 管理を維持）
    async function getFolderId(author, pid) {
        function searchFolder(folderList, authorName, userPid) {
            if (!Array.isArray(folderList)) return undefined;
            for (let folder of folderList) {
                let description = folder.description;
                description = description ? description.match(/(?<=pid ?[:=] ?)\d+/) : "";
                if ((description && description[0] === String(userPid)) || folder.name === authorName) {
                    if (description) {
                        if (description[0] !== String(userPid)) {
                            continue;
                        }
                    } else if (userPid) {
                        let d = "";
                        for (let s of (folder.description || "").split("\n")) {
                            if (!/^ *pid ?[:=] ?/.test(s)) {
                                d += "\n" + s;
                            }
                        }
                        const newDesc = `pid = ${userPid}${d}`;
                        updateFolder({
                            "folderId": folder.id,
                            "newDescription": newDesc
                        });
                        folder.description = newDesc;
                    }
                    return folder;
                }
            }
            for (let folder of folderList) {
                if (Array.isArray(folder.children) && folder.children.length > 0) {
                    let target = searchFolder(folder.children, authorName, userPid);
                    if (target) return target;
                }
            }
            return undefined;
        }

        if (!pid) {
            console.warn("ユーザーIDの取得に失敗しました。");
        }
        if (!author && !pid) return undefined;

        let dlFolder;
        if (Array.isArray(folders)) {
            if (searchDirName === "" && searchDirId === "") {
                dlFolder = searchFolder(folders, author, pid);
            } else if (searchDirId !== "") {
                const parentNode = findFolderNodeById(folders, searchDirId);
                dlFolder = parentNode ? searchFolder(parentNode.children, author, pid) : searchFolder(folders, author, pid);
            } else {
                for (let folder of folders) {
                    if (folder.name === searchDirName) {
                        searchDirId = folder.id;
                        dlFolder = searchFolder(folder.children, author, pid);
                        if (dlFolder) break;
                    } else {
                        let description = folder.description ? folder.description.match(/(?<=pid ?[:=] ?)\d+/) : null;
                        if ((description && description[0] === String(pid)) || folder.name === author) {
                            if (description) {
                                if (description[0] !== String(pid)) {
                                    continue;
                                }
                            } else if (pid) {
                                let d = "";
                                for (let s of (folder.description || "").split("\n")) {
                                    if (!/^ *pid ?[:=] ?/.test(s)) {
                                        d += "\n" + s;
                                    }
                                }
                                const newDesc = `pid = ${pid}${d}`;
                                updateFolder({
                                    "folderId": folder.id,
                                    "newDescription": newDesc
                                });
                                folder.description = newDesc;
                            }
                            dlFolder = folder;
                            break;
                        }
                    }
                }
            }
        } else {
            alert("ダウンロードに失敗しました！");
            return undefined;
        }

        if (!dlFolder) {
            if (run_mode === "else") {
                if (!folders_need_create.some((f) => String(f.pid) === String(pid) && f.author === author)) {
                    folders_need_create.push({ author, pid });
                }
                return undefined;
            } else {
                dlFolder = await createFolder(author, pid);
            }
        }
        return dlFolder ? dlFolder.id : undefined;
    }

    // フォルダ新規作成（親フォルダ指定時は親ノードの children にも正しく登録）
    async function createFolder(authorName, pid, parentFolderId, subfolder = false) {
        let folderName = dirNameFormater
            .replaceAll(/\$\{authorName\}/g, authorName)
            .replaceAll(/\$\{pid\}/g, pid);
        if (subfolder) {
            folderName = authorName || String(pid || "Untitled");
        }
        let resolvedParent = parentFolderId || searchDirId || undefined;
        if (resolvedParent === "") resolvedParent = undefined;

        try {
            const result = await gmRequestEagle({
                url: EAGLE_CREATE_FOLDER_API_URL,
                method: "POST",
                data: { folderName, parent: resolvedParent }
            });
            if (result && result.status === "success" && result.data && result.data.id) {
                const desc = pid ? `pid = ${pid}` : "";
                if (desc) {
                    updateFolder({
                        "folderId": result.data.id,
                        "newDescription": desc
                    });
                }
                const createdNode = {
                    id: result.data.id,
                    name: folderName,
                    description: desc,
                    children: []
                };
                if (!subfolder) {
                    const parentNode = resolvedParent ? findFolderNodeById(folders, resolvedParent) : null;
                    if (parentNode && Array.isArray(parentNode.children)) {
                        parentNode.children.push(createdNode);
                    } else if (Array.isArray(folders)) {
                        folders.push(createdNode);
                    }
                }
                return result.data;
            }
        } catch (e) {
            console.error("Eagleフォルダ作成エラー:", e);
        }
        alert("フォルダの作成に失敗しました！");
        return undefined;
    }

    // フォルダコメント更新
    function updateFolder(data) {
        if (Number(build_ver) < edit_folder_info) {
            return;
        }
        gmRequestEagle({
            url: EAGLE_UPDATE_FOLDER_API_URL,
            method: "POST",
            data
        }).catch((e) => {
            console.error("Eagleフォルダ情報更新エラー:", e, data);
        });
    }

    // =========================================================================
    // 一覧一括ダウンロード処理（案A：作品ページとサブフォルダ・連番仕様を完全統一）
    // =========================================================================

    function addToDownloadList(url, allPage = false) {
        url = normalizeArtworkUrl(url);
        if (!url || url in data_list) return;
        if (download_list.some((entry) => entry.url === url)) return;
        download_list.push({ url, allPage });
    }

    async function parseDownloadList() {
        let count = 0;
        for (let i = 0; i < download_list.length; i++) {
            const { url, allPage } = download_list[i];
            if (i > 0 || waitTime > 0) {
                await sleep(waitTime);
            }
            try {
                if (allPage) {
                    const items = await getImagesPage(url);
                    if (items && items.length > 0) {
                        await getFolderId(items[0].author, items[0].authorId);
                        data_list[url] = items;
                        count += items.length;
                    }
                } else {
                    const single = await getImagePage(url);
                    if (single) {
                        await getFolderId(single.author, single.authorId);
                        data_list[url] = [single];
                        count += 1;
                    }
                }
                console.log(`解析済み: ${i + 1}/${download_list.length} 件（計 ${count} 枚）`);
            } catch (e) {
                console.error(`作品情報の取得に失敗しました: ${url}`, e);
            }
        }
        download_list = [];
        return count;
    }

    async function downloadList() {
        if (download_list.length === 0) return;
        const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
        if (!ready) return;

        const prevMode = run_mode;
        run_mode = "else";
        let items_num = await parseDownloadList();
        for (let folder of folders_need_create) {
            await createFolder(folder.author, folder.pid);
        }
        folders_need_create = [];

        // 案A：単一ページ作品は絵師フォルダ直下へ、複数ページ作品は作品ページ同様に CREATE_SUBFOLDER ＆連番を適用して一括保存
        for (let url in data_list) {
            const entries = data_list[url];
            if (!entries || entries.length === 0) continue;
            const first = entries[0];
            let targetFolderId = await getFolderId(first.author, first.authorId);

            if (entries.length > 1) {
                if (createSubfolder) {
                    const artworkTitle = first.artworkTitle || first.item.name.replace(/_\d+$/, "");
                    const sub = await createFolder(artworkTitle, first.authorId, targetFolderId, true);
                    if (sub && sub.id) {
                        targetFolderId = sub.id;
                    }
                }
                const payload = {
                    items: entries.map((e) => e.item)
                };
                if (targetFolderId !== undefined) {
                    payload.folderId = targetFolderId;
                }
                await downloadAll(payload);
            } else {
                if (targetFolderId !== undefined) {
                    first.item.folderId = targetFolderId;
                }
                await download(first.item);
            }
        }
        data_list = {};
        run_mode = prevMode;
        console.log(`Eagleへのインポート送信完了（計 ${items_num} 枚）`);
    }

    // 作品URLから1ページ目の画像情報を取得
    async function getImagePage(url) {
        const canonicalUrl = normalizeArtworkUrl(url);
        const illustId = extractIllustId(canonicalUrl);
        if (!illustId) {
            throw new Error(`Invalid Pixiv artwork URL: ${url}`);
        }
        const illustData = await fetchPixivIllustAjax(illustId);
        const meta = normalizeIllustMetadata(illustData, illustId);
        let originalUrl = illustData.urls && illustData.urls.original;
        if (!originalUrl) {
            const pages = await fetchPixivIllustPagesAjax(illustId);
            originalUrl = pages[0] || "";
        }
        const item = {
            "website": canonicalUrl,
            "url": originalUrl,
            "name": meta.name,
            "annotation": meta.annotation,
            "tags": meta.tags,
            "modificationTime": meta.modificationTime,
            "headers": HEADERS
        };
        return { item, author: meta.author, authorId: meta.id, artworkTitle: meta.name };
    }

    // 作品URLから全ページの画像情報を取得（複数枚時は タイトル_0, タイトル_1... を付与）
    async function getImagesPage(url) {
        const canonicalUrl = normalizeArtworkUrl(url);
        const illustId = extractIllustId(canonicalUrl);
        if (!illustId) {
            throw new Error(`Invalid Pixiv artwork URL: ${url}`);
        }
        const illustData = await fetchPixivIllustAjax(illustId);
        const meta = normalizeIllustMetadata(illustData, illustId);
        let pageUrls = [];
        if ((illustData.pageCount || 1) > 1) {
            try {
                pageUrls = await fetchPixivIllustPagesAjax(illustId);
            } catch (e) {
                console.warn("ページ一覧API取得失敗、URL推測にフォールバックします", e);
            }
        }
        if (pageUrls.length === 0 && illustData.urls && illustData.urls.original) {
            pageUrls.push(illustData.urls.original);
            for (let i = 1; i < (illustData.pageCount || 1); i++) {
                pageUrls.push(illustData.urls.original.replace(/_p0(\.[a-zA-Z0-9]+)$/, `_p${i}$1`));
            }
        }
        const isMulti = pageUrls.length > 1;
        return pageUrls.map((pageUrl, idx) => ({
            item: {
                "website": canonicalUrl,
                "url": pageUrl,
                "name": isMulti ? `${meta.name}_${idx}` : meta.name,
                "annotation": meta.annotation,
                "tags": meta.tags,
                "modificationTime": meta.modificationTime,
                "headers": HEADERS
            },
            author: meta.author,
            authorId: meta.id,
            artworkTitle: meta.name
        }));
    }

    // =========================================================================
    // SPAルーティング＆単一デバウンスMutationObserver（ポーリング不要・クラス非依存）
    // =========================================================================

    let _wr = function (type) {
        var orig = history[type];
        return function () {
            var rv = orig.apply(this, arguments);
            var e = new Event(type);
            e.arguments = arguments;
            window.dispatchEvent(e);
            return rv;
        };
    };
    history.pushState = _wr('pushState');
    history.replaceState = _wr('replaceState');
    window.addEventListener('replaceState', () => scheduleDomScan(0));
    window.addEventListener('pushState', () => scheduleDomScan(0));
    window.addEventListener('popstate', () => scheduleDomScan(0));

    let scanTimer = null;
    function scheduleDomScan(delay = 100) {
        if (scanTimer !== null) return;
        scanTimer = setTimeout(() => {
            scanTimer = null;
            scanPageElements();
        }, delay);
    }

    if (document.body) {
        const domObserver = new MutationObserver(() => {
            scheduleDomScan(120);
        });
        domObserver.observe(document.body, { childList: true, subtree: true });
    }

    var waitingForRun;
    scanPageElements();

    // 全ページ構造に対応するクラス非依存スキャン
    function scanPageElements() {
        if (waitingForRun) {
            waitingForRun();
            waitingForRun = undefined;
        }
        const path = getNormalizedPathname();

        // 1. 作品詳細ページ（SPA遷移追従含む）
        if (/^\/artworks\/\d+/.test(path)) {
            const toolbar = getArtworkToolbar();
            if (toolbar) {
                setMode(toolbar);
            }
        }

        // 2. ランキングページのツールバー注入
        if (path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php")) {
            rankingPage();
        }

        // 3. 全サムネイルへのチェックボックス／個別DLボタン注入
        const isUgoiraRanking = (path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php")) && location.search.indexOf("content=ugoira") !== -1;
        if (!isUgoiraRanking) {
            const links = document.querySelectorAll("a[href*='/artworks/']");
            for (let i = 0; i < links.length; i++) {
                const a = links[i];
                if (!isArtworkThumbnailLink(a)) continue;
                const box = resolveThumbnailBox(a);
                if (!box) continue;
                const canonicalUrl = normalizeArtworkUrl(a.href || a.getAttribute("href"));
                if (useCheckbox) {
                    if (!box.querySelector(".to_eagle")) {
                        const cs = window.getComputedStyle(box);
                        if (cs && cs.position === "static") {
                            box.style.position = "relative";
                        }
                        box.prepend(createCheckbox(canonicalUrl));
                    }
                } else {
                    if (!box.querySelector(".dl_to_eagle")) {
                        const actionAnchor = findThumbnailActionAnchor(box);
                        if (actionAnchor && actionAnchor.parentElement) {
                            actionAnchor.parentElement.appendChild(addDownloadButton(canonicalUrl));
                        } else {
                            const cs = window.getComputedStyle(box);
                            if (cs && cs.position === "static") {
                                box.style.position = "relative";
                            }
                            const fallbackBtn = addDownloadButton(canonicalUrl);
                            fallbackBtn.style.position = "absolute";
                            fallbackBtn.style.right = "4px";
                            fallbackBtn.style.bottom = "4px";
                            box.appendChild(fallbackBtn);
                        }
                    }
                }
            }
        }

        // 4. チェックボックス方式の時、各一覧セクション／グリッドの上部へ「全選択 / キャンセル / ダウンロード」を配置
        if (useCheckbox && !(path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php"))) {
            mountSectionToolbars();
        }
    }

    // 一覧セクション・リスト・汎用<div>グリッドを構造検出し、重複なく一括操作バーを配置
    function mountSectionToolbars() {
        const mainFig = getMainArtworkFigure();
        const scopes = [];
        const seenScopes = new Set();

        function registerScope(scopeEl, headerEl, fallbackBeforeEl) {
            if (!scopeEl || seenScopes.has(scopeEl)) return;
            if (mainFig && scopeEl.contains(mainFig)) return;
            seenScopes.add(scopeEl);
            scopes.push({ scopeEl, headerEl, fallbackBeforeEl });
        }

        // (a) <section> ベースのリスト（ホーム、フォロー新着、ユーザーホーム、関連作品等）
        const sections = document.querySelectorAll("section");
        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            if (mainFig && sec.contains(mainFig)) {
                const children = sec.children;
                for (let j = 0; j < children.length; j++) {
                    const child = children[j];
                    if (!child.contains(mainFig) && child.querySelector("a[href*='/artworks/'] img, a[href*='/artworks/'] figure")) {
                        const h = findHeaderInScope(child);
                        registerScope(child, h, child.firstElementChild);
                    }
                }
                continue;
            }
            if (sec.querySelector("a[href*='/artworks/'] img, a[href*='/artworks/'] figure")) {
                const h = findHeaderInScope(sec);
                registerScope(sec, h, sec.firstElementChild);
            }
        }

        // (b) <ul> リスト（<section>を持たないユーザーイラスト／マンガ／ブックマーク一覧等）
        const uls = document.querySelectorAll("ul");
        for (let i = 0; i < uls.length; i++) {
            const ul = uls[i];
            if (isInsideMountedScope(ul, seenScopes)) continue;
            if (!ul.querySelector("li a[href*='/artworks/'] img, li a[href*='/artworks/'] figure")) continue;
            let scopeEl = ul.parentElement || ul;
            let headerEl = null;
            let cur = ul.parentElement;
            for (let depth = 0; depth < 3 && cur && cur !== document.body; depth++) {
                if (mainFig && cur.contains(mainFig)) break;
                const candidate = findHeaderBeforeList(cur, ul);
                if (candidate) {
                    scopeEl = cur;
                    headerEl = candidate;
                    break;
                }
                cur = cur.parentElement;
            }
            registerScope(scopeEl, headerEl, ul);
        }

        // (c) <section> も <ul> も使わない純粋 <div> グリッド（Next.js タグ検索一覧等）を最小共通祖先（LCA）で検出
        const orphanThumbs = [];
        const allLinks = document.querySelectorAll("a[href*='/artworks/']");
        for (let i = 0; i < allLinks.length; i++) {
            if (!isArtworkThumbnailLink(allLinks[i])) continue;
            if (isInsideMountedScope(allLinks[i], seenScopes)) continue;
            if (allLinks[i].closest("aside, nav")) continue;
            orphanThumbs.push(allLinks[i]);
        }
        if (orphanThumbs.length >= 2) {
            let anc = orphanThumbs[0].parentElement;
            while (anc && anc !== document.body && anc.tagName !== "MAIN") {
                if (mainFig && anc.contains(mainFig)) break;
                const contained = orphanThumbs.filter((t) => anc.contains(t)).length;
                if (contained >= 2) {
                    let scopeEl = anc;
                    let headerEl = findHeaderInScope(anc);
                    let cur = anc.parentElement;
                    for (let depth = 0; !headerEl && depth < 3 && cur && cur !== document.body; depth++) {
                        if (mainFig && cur.contains(mainFig)) break;
                        const candidate = findHeaderBeforeList(cur, anc);
                        if (candidate) {
                            scopeEl = cur;
                            headerEl = candidate;
                            break;
                        }
                        cur = cur.parentElement;
                    }
                    registerScope(scopeEl, headerEl, anc);
                    break;
                }
                anc = anc.parentElement;
            }
        }

        for (let i = 0; i < scopes.length; i++) {
            const { scopeEl, headerEl, fallbackBeforeEl } = scopes[i];
            if (scopeEl.dataset.eagleToolbarMounted === "1" || scopeEl.querySelector(".button_to_eagle")) {
                scopeEl.dataset.eagleToolbarMounted = "1";
                continue;
            }
            const [button1, button2, button3] = createThreeButtons(scopeEl);
            if (headerEl) {
                headerEl.appendChild(button1);
                headerEl.appendChild(button2);
                headerEl.appendChild(button3);
            } else if (fallbackBeforeEl && fallbackBeforeEl.parentElement) {
                const bar = document.createElement("div");
                bar.className = "eagle_toolbar_fallback";
                bar.style.cssText = "display: flex; align-items: center; margin: 8px 0; flex-wrap: wrap;";
                bar.appendChild(button1);
                bar.appendChild(button2);
                bar.appendChild(button3);
                fallbackBeforeEl.parentElement.insertBefore(bar, fallbackBeforeEl);
            }
            scopeEl.dataset.eagleToolbarMounted = "1";
        }
    }

    function isInsideMountedScope(el, seenScopes) {
        let cur = el;
        while (cur && cur !== document.body) {
            if (seenScopes.has(cur) || (cur.dataset && cur.dataset.eagleToolbarMounted === "1")) return true;
            cur = cur.parentElement;
        }
        return false;
    }

    function findHeaderInScope(scopeEl) {
        const headings = scopeEl.querySelectorAll("h1, h2, h3");
        for (let i = 0; i < headings.length; i++) {
            const h = headings[i];
            if (h.closest("li") || h.closest("figcaption") || h.closest("a")) continue;
            if (h.parentElement && h.parentElement !== scopeEl && !h.parentElement.querySelector("a[href*='/artworks/'] img, a[href*='/artworks/'] figure")) {
                return h.parentElement;
            }
            return h;
        }
        return null;
    }

    function findHeaderBeforeList(container, listEl) {
        const headings = container.querySelectorAll("h1, h2, h3");
        for (let i = 0; i < headings.length; i++) {
            const h = headings[i];
            if (h.closest("li") || h.closest("figcaption") || h.closest("a")) continue;
            if (h.compareDocumentPosition(listEl) & Node.DOCUMENT_POSITION_FOLLOWING) {
                return (h.parentElement && !h.parentElement.contains(listEl)) ? h.parentElement : h;
            }
        }
        return null;
    }

    // ランキングページの一括バー配置（<ol> 構造ベース＋旧 nav.column-menu フォールバック）
    function rankingPage() {
        if (!useCheckbox || location.search.indexOf("content=ugoira") !== -1) {
            return;
        }
        const legacyNav = document.querySelector("nav.column-menu");
        const modernList = document.querySelector("main ol, ol");
        if (legacyNav) {
            if (legacyNav.querySelector(".eagle-ranking-menu")) return;
        } else if (modernList && modernList.querySelector("li a[href*='/artworks/']")) {
            if (document.querySelector(".eagle-ranking-menu")) return;
        } else {
            return;
        }

        let pos = document.createElement("ul");
        pos.className = "menu-items eagle-ranking-menu";
        if (!legacyNav) {
            pos.style.cssText = "display: flex; list-style: none; padding: 8px 0; margin: 8px 0; gap: 8px; align-items: center;";
        }
        let button1 = document.createElement("li");
        button1.innerHTML = '<a style="cursor: pointer; color: #258fb8; padding: 10px; background: none; border: none; font-weight: bold; white-space: nowrap;">全選択</a>';
        let button2 = document.createElement("li");
        button2.innerHTML = '<a style="cursor: pointer; color: #258fb8; padding: 10px; background: none; border: none; font-weight: bold; white-space: nowrap;">キャンセル</a>';
        let button3 = document.createElement("li");
        button3.innerHTML = '<a style="cursor: pointer; color: #258fb8; padding: 10px; background: none; border: none; font-weight: bold; white-space: nowrap;">ダウンロード</a>';

        const getRankingCheckboxes = () => {
            if (modernList && !legacyNav) {
                return $(".to_eagle", modernList);
            }
            return $(".to_eagle");
        };

        button1.addEventListener("click", () => {
            getRankingCheckboxes().each((i, e) => { e.checked = true; });
        });
        button2.addEventListener("click", () => {
            getRankingCheckboxes().each((i, e) => { e.checked = false; });
        });
        button3.addEventListener("click", () => {
            const boxes = getRankingCheckboxes();
            if (boxes.length === 0) return;
            boxes.each((i, e) => {
                if (e.checked) {
                    const artUrl = resolveArtworkUrlFromControl(e);
                    if (artUrl) addToDownloadList(artUrl, DLMultiple);
                    e.checked = false;
                }
            });
            if (download_list.length > 0) {
                downloadList();
                $("a", button3).css("color", "rgb(0 150 250 / 70%)");
            }
        });
        pos.appendChild(button1);
        pos.appendChild(button2);
        pos.appendChild(button3);
        if (legacyNav) {
            legacyNav.append(pos);
        } else if (modernList && modernList.parentElement) {
            modernList.parentElement.insertBefore(pos, modernList);
        }
    }

    // =========================================================================
    // 作品詳細ページ処理（API主導モード判定＋構造フォールバック・クラス完全非依存）
    // =========================================================================

    function isDomStaleForArtwork(currentArtworkId) {
        const renderedMarker = document.querySelector("main figcaption [data-ga4-label='work_content'][data-ga4-entity-id]");
        if (renderedMarker) {
            const entityId = renderedMarker.getAttribute("data-ga4-entity-id") || "";
            const m = entityId.match(/^illust\/(\d+)$/);
            if (m && m[1] !== currentArtworkId) return true;
            if (m && m[1] === currentArtworkId) return false;
        }
        const fig = getMainArtworkFigure();
        const img = fig ? fig.querySelector("img[src*='pximg.net']") : null;
        if (img) {
            const m = (img.getAttribute("src") || "").match(/\/(\d+)_p\d+/);
            if (m && m[1] !== currentArtworkId) return true;
        }
        return false;
    }

    async function setMode(initialToolbar) {
        const currentArtworkId = extractIllustId(location.pathname);
        if (!currentArtworkId) return;
        if (isDomStaleForArtwork(currentArtworkId)) return;

        const toolbar = initialToolbar || getArtworkToolbar();
        if (!toolbar) return;

        if (toolbar.dataset.eagleArtworkId === currentArtworkId && (toolbar.querySelector(".eagle-artwork-btn-wrap") || toolbar.dataset.eagleUgoira === "1")) {
            return;
        }
        if (toolbar.dataset.eagleMountingId === currentArtworkId) {
            return;
        }
        toolbar.dataset.eagleMountingId = currentArtworkId;

        // APIから作品種別（illustType / pageCount）を確定取得（失敗時のみ構造DOM判定へフォールバック）
        let illustData = null;
        try {
            illustData = await fetchPixivIllustAjax(currentArtworkId);
        } catch (e) {
            illustData = null;
        }

        // 非同期取得中に別作品へSPA遷移していた場合は中断
        if (extractIllustId(location.pathname) !== currentArtworkId) {
            delete toolbar.dataset.eagleMountingId;
            return;
        }
        const liveToolbar = getArtworkToolbar() || toolbar;
        delete toolbar.dataset.eagleMountingId;
        delete liveToolbar.dataset.eagleMountingId;

        if (liveToolbar.dataset.eagleArtworkId === currentArtworkId && (liveToolbar.querySelector(".eagle-artwork-btn-wrap") || liveToolbar.dataset.eagleUgoira === "1")) {
            return;
        }
        liveToolbar.querySelectorAll(".eagle-artwork-btn-wrap").forEach((el) => el.remove());
        delete liveToolbar.dataset.eagleUgoira;
        liveToolbar.dataset.eagleArtworkId = currentArtworkId;

        function changeStyle(buttonWrapper) {
            const btn = buttonWrapper.querySelector("button") || buttonWrapper;
            btn.classList.add("eagle-downloaded");
            btn.style.color = "#0096fa";
            btn.style.borderColor = "#0096fa";
        }

        function createNormalButton(text) {
            ensureArtworkButtonStyles();
            let button = document.createElement("div");
            button.setAttribute("class", "eagle-artwork-btn-wrap");
            button.setAttribute("style", "margin-right: 16px; display: inline-flex; align-items: center; flex: 0 0 auto; flex-shrink: 0;");
            const dark = isDarkMode();
            const darkCls = dark ? " eagle-dark" : "";
            const inlineFallback = dark
                ? "display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 9999px; border: 1px solid rgba(255,255,255,0.22); background-color: rgba(255,255,255,0.10); color: #f5f5f5; font-size: 12px; font-weight: 700; line-height: 1; white-space: nowrap; word-break: keep-all; flex: 0 0 auto; flex-shrink: 0; cursor: pointer;"
                : "display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 9999px; border: 1px solid rgba(0,0,0,0.14); background-color: rgba(0,0,0,0.05); color: #1f1f1f; font-size: 12px; font-weight: 700; line-height: 1; white-space: nowrap; word-break: keep-all; flex: 0 0 auto; flex-shrink: 0; cursor: pointer;";
            button.innerHTML = `<button type="button" class="eagle-artwork-dl-btn${darkCls}" style="${inlineFallback}"><span>${text}</span></button>`;
            return button;
        }

        // 単一画像作品をインポート用データへ変換
        async function buildSingleImageData() {
            const meta = await resolveArtworkMetadata(currentArtworkId);
            let imageUrl = "";
            try {
                const data = await fetchPixivIllustAjax(currentArtworkId);
                imageUrl = (data.urls && data.urls.original) || "";
            } catch (e) {}
            if (!imageUrl) {
                const targets = getArtworkPageTargets(currentArtworkId);
                imageUrl = (targets[0] && targets[0].originalUrl) || "";
            }
            if (!imageUrl) {
                alert("ダウンロードに失敗しました！");
                return [null, null, null];
            }
            const payload = {
                "url": imageUrl,
                "name": meta.name,
                "website": normalizeArtworkUrl(location.href),
                "tags": meta.tags,
                "annotation": meta.annotation,
                "modificationTime": meta.modificationTime,
                "headers": HEADERS
            };
            return [payload, meta.author, meta.id];
        }

        // 複数ページ全件をインポート用データへ変換（API優先＋DOMフォールバック）
        async function buildAllPagesData(domFallbackLinks) {
            let urls = [];
            try {
                urls = await fetchPixivIllustPagesAjax(currentArtworkId);
            } catch (e) {
                if (domFallbackLinks && domFallbackLinks.length > 0) {
                    domFallbackLinks.each((_, el) => {
                        if (el && el.href) urls.push(el.href);
                    });
                } else {
                    const targets = getArtworkPageTargets(currentArtworkId);
                    urls = targets.map((t) => t.originalUrl).filter(Boolean);
                }
            }
            if (urls.length === 0) {
                alert("ダウンロードに失敗しました！");
                return [null, null, null, null];
            }
            const meta = await resolveArtworkMetadata(currentArtworkId);
            const website = normalizeArtworkUrl(location.href);
            const data = {
                "items": urls.map((href, idx) => ({
                    "url": href,
                    "name": `${meta.name}_${idx}`,
                    "website": website,
                    "annotation": meta.annotation,
                    "tags": meta.tags,
                    "modificationTime": meta.modificationTime,
                    "headers": HEADERS
                }))
            };
            return [data, meta.author, meta.id, meta.name];
        }

        // メイン作品figure内のチェック済み画像のみをインポート用データへ変換（_p{番号} ページ番号マッピング対応）
        async function buildSelectedPagesData() {
            const fig = getMainArtworkFigure();
            const checkboxes = fig ? Array.from(fig.querySelectorAll(".to_eagle")) : [];
            const checkedBoxes = checkboxes.filter((cb) => cb.checked);
            if (checkedBoxes.length === 0) {
                return [null, null, null, null];
            }
            let apiUrls = [];
            try {
                apiUrls = await fetchPixivIllustPagesAjax(currentArtworkId);
            } catch (e) {
                apiUrls = [];
            }
            const meta = await resolveArtworkMetadata(currentArtworkId);
            const website = normalizeArtworkUrl(location.href);
            const items = [];
            for (const cb of checkedBoxes) {
                const pageIdx = cb.dataset.pageIndex !== undefined ? Number(cb.dataset.pageIndex) : checkboxes.indexOf(cb);
                let href = (Number.isInteger(pageIdx) && apiUrls[pageIdx]) || cb.dataset.originalUrl || "";
                if (!href && cb.parentElement && cb.parentElement.nextElementSibling && cb.parentElement.nextElementSibling.href) {
                    href = cb.parentElement.nextElementSibling.href;
                }
                if (!href) continue;
                items.push({
                    "url": href,
                    "name": `${meta.name}_${Number.isInteger(pageIdx) ? pageIdx : items.length}`,
                    "website": website,
                    "annotation": meta.annotation,
                    "tags": meta.tags,
                    "modificationTime": meta.modificationTime,
                    "headers": HEADERS
                });
            }
            return [{ items }, meta.author, meta.id, meta.name];
        }

        // 単一画像モード
        function imagePage() {
            run_mode = "image";
            let button = createNormalButton("ダウンロード");
            liveToolbar.appendChild(button);
            button.addEventListener("click", async function () {
                const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
                if (!ready) return;
                triggerAutoFavor(liveToolbar);
                let [data, author, id] = await buildSingleImageData();
                if (!data) return;
                let dlFolderId = await getFolderId(author, id);
                if (dlFolderId !== undefined) {
                    data.folderId = dlFolderId;
                }
                if (await download(data)) {
                    changeStyle(button);
                }
            });
        }

        // 複数画像イラストモード
        function multiImagesPage() {
            run_mode = "multi_images";
            let button = createNormalButton("ダウンロード");
            liveToolbar.appendChild(button);
            button.addEventListener("click", async () => {
                const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
                if (!ready) return;
                triggerAutoFavor(liveToolbar);
                let [data, author, id, name] = await buildAllPagesData();
                if (!data) return;
                let dlFolderId = await getFolderId(author, id);
                if (data.items.length > 1 && createSubfolder) {
                    let sub = await createFolder(name, id, dlFolderId, true);
                    if (sub && sub.id) dlFolderId = sub.id;
                }
                if (dlFolderId !== undefined) {
                    data.folderId = dlFolderId;
                }
                if (await downloadAll(data)) {
                    changeStyle(button);
                }
            });

            let added = false;
            let pageBoxObserver = null;

            function addImagesCheckbox() {
                if (extractIllustId(location.pathname) !== currentArtworkId) return;
                const targets = getArtworkPageTargets(currentArtworkId);
                for (const { element, originalUrl, pageIndex } of targets) {
                    const prev = element.previousElementSibling;
                    if (prev && prev.querySelector && prev.querySelector(".to_eagle")) {
                        continue;
                    }
                    if (element.parentElement) {
                        const cs = window.getComputedStyle(element.parentElement);
                        if (cs && cs.position === "static") {
                            element.parentElement.style.position = "relative";
                        }
                    }
                    const cbWrap = createCheckbox();
                    const cbInput = cbWrap.querySelector(".to_eagle");
                    if (cbInput) {
                        cbInput.dataset.pageIndex = String(pageIndex);
                        if (originalUrl) cbInput.dataset.originalUrl = originalUrl;
                    }
                    element.before(cbWrap);
                }
            }

            function changeButton() {
                if (added) return;
                added = true;
                $("span", button)[0].innerText = "すべてをダウンロード";
                let button2 = createNormalButton("選択した画像をダウンロード");
                liveToolbar.appendChild(button2);
                button2.addEventListener("click", async () => {
                    const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
                    if (!ready) return;
                    let [data, author, id, name] = await buildSelectedPagesData();
                    if (!data || data.items.length === 0) return;
                    let dlFolderId = await getFolderId(author, id);
                    if (data.items.length > 1 && createSubfolder) {
                        let sub = await createFolder(name, id, dlFolderId, true);
                        if (sub && sub.id) dlFolderId = sub.id;
                    }
                    if (dlFolderId !== undefined) {
                        data.folderId = dlFolderId;
                    }
                    if (await downloadAll(data)) {
                        changeStyle(button2);
                    }
                });

                addImagesCheckbox();
                const fig = getMainArtworkFigure();
                if (fig && !pageBoxObserver) {
                    pageBoxObserver = new MutationObserver(() => addImagesCheckbox());
                    pageBoxObserver.observe(fig, { childList: true, subtree: true });
                }
            }

            const targets = getArtworkPageTargets(currentArtworkId);
            if (targets.length > 0) {
                targets[0].element.addEventListener("click", changeButton);
            }
            const showAllBtn = getShowAllButton();
            if (showAllBtn) {
                showAllBtn.addEventListener("click", changeButton);
            }
            for (let i = 0; i < liveToolbar.children.length; i++) {
                if (classifyToolbarControl(liveToolbar.children[i]) === "bookmark") {
                    liveToolbar.children[i].addEventListener("click", changeButton);
                }
            }
            if (targets.length > 1) {
                changeButton();
            }
        }

        // マンガモード（作品ページ＋マンガビューア両対応、クラス非依存）
        function mangaPage() {
            run_mode = "manga";
            let button = createNormalButton("ダウンロード");
            liveToolbar.appendChild(button);
            button.addEventListener("click", async () => {
                const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
                if (!ready) return;
                triggerAutoFavor(liveToolbar);
                let [data, author, id, name] = await buildAllPagesData();
                if (!data) return;
                let dlFolderId = await getFolderId(author, id);
                if (data.items.length > 1 && createSubfolder) {
                    let sub = await createFolder(name, id, dlFolderId, true);
                    if (sub && sub.id) dlFolderId = sub.id;
                }
                if (dlFolderId !== undefined) {
                    data.folderId = dlFolderId;
                }
                if (await downloadAll(data)) {
                    changeStyle(button);
                }
            });

            let added = false;
            function createButtons() {
                if (added) return;
                added = true;

                function createMangaButton(name) {
                    let btn = document.createElement("button");
                    btn.className = "eagle-manga-dl-btn";
                    btn.type = "button";
                    btn.style.cssText = "display: inline-flex; align-items: center; gap: 4px; background: none; border: none; color: inherit; cursor: pointer; font-weight: bold; padding: 4px 8px; white-space: nowrap; flex-shrink: 0;";
                    btn.innerHTML = `<svg viewBox="0 0 48 48" width="28" height="28" style="fill: currentColor; flex-shrink: 0;"><path fill-rule="evenodd" clip-rule="evenodd" d="M31.4142 26.5858C32.1953 27.3668 32.1953 28.6332 31.4142 29.4142L25.4142 35.4142C24.6332 36.1953 23.3668 36.1953 22.5858 35.4142C21.8047 34.6332 21.8047 33.3668 22.5858 32.5858L28.5858 26.5858C29.3668 25.8047 30.6332 25.8047 31.4142 26.5858Z"></path><path fill-rule="evenodd" clip-rule="evenodd" d="M16.5858 26.5858C17.3668 25.8047 18.6332 25.8047 19.4142 26.5858L25.4142 32.5858C26.1953 33.3668 26.1953 34.6332 25.4142 35.4142C24.6332 36.1953 23.3668 36.1953 22.5858 35.4142L16.5858 29.4142C15.8047 28.6332 15.8047 27.3668 16.5858 26.5858Z"></path><path d="M22 14C22 12.8954 22.8954 12 24 12V12C25.1046 12 26 12.8954 26 14L26 34C26 35.1046 25.1046 36 24 36V36C22.8954 36 22 35.1046 22 34L22 14Z"></path></svg>`;
                    let span = document.createElement("span");
                    span.style.whiteSpace = "nowrap";
                    span.innerText = name;
                    btn.appendChild(span);
                    return btn;
                }

                let button1 = createMangaButton("すべてをダウンロード");
                button1.addEventListener("click", async () => {
                    const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
                    if (!ready) return;
                    let [data, author, id, name] = await buildAllPagesData($(MANGA_SRC));
                    if (!data) return;
                    let dlFolderId = await getFolderId(author, id);
                    if (data.items.length > 1 && createSubfolder) {
                        let sub = await createFolder(name, id, dlFolderId, true);
                        if (sub && sub.id) dlFolderId = sub.id;
                    }
                    if (dlFolderId !== undefined) {
                        data.folderId = dlFolderId;
                    }
                    if (await downloadAll(data)) {
                        button1.style.color = "#0096fa";
                    }
                });

                function tryMountMangaViewerButton() {
                    if (document.querySelector(".eagle-manga-dl-btn")) return true;
                    const pageLink = document.querySelector(MANGA_SRC);
                    if (!pageLink) return false;
                    const viewerRoot = pageLink.closest("[dir]") || (pageLink.parentElement && pageLink.parentElement.parentElement && pageLink.parentElement.parentElement.parentElement);
                    let viewerPos = null;
                    if (viewerRoot && viewerRoot.children.length >= 2) {
                        viewerPos = viewerRoot.children[viewerRoot.children.length - 1];
                    } else if (pageLink.parentElement) {
                        viewerPos = pageLink.parentElement;
                    }
                    if (viewerPos && !viewerPos.querySelector(".eagle-manga-dl-btn")) {
                        viewerPos.appendChild(button1);
                        return true;
                    }
                    return false;
                }

                if (!tryMountMangaViewerButton() && document.body) {
                    const viewerObs = new MutationObserver(() => {
                        if (extractIllustId(location.pathname) !== currentArtworkId) {
                            viewerObs.disconnect();
                            return;
                        }
                        tryMountMangaViewerButton();
                    });
                    viewerObs.observe(document.body, { childList: true, subtree: true });
                }
            }

            const targets = getArtworkPageTargets(currentArtworkId);
            if (targets.length > 0) {
                targets[0].element.addEventListener("click", createButtons);
            }
            const showAllBtn = getShowAllButton();
            if (showAllBtn) {
                showAllBtn.addEventListener("click", createButtons);
            }
        }

        // うごイラモード
        function ugoiraPage() {
            run_mode = "ugoira";
            liveToolbar.dataset.eagleUgoira = "1";
            console.log("うごイラは現在対応していません。");
        }

        // 1) APIレスポンスがある場合は illustType と pageCount から 100% 確定判定
        if (illustData) {
            const illustType = Number(illustData.illustType);
            const pageCount = Number(illustData.pageCount || 1);
            if (illustType === 2) return ugoiraPage();
            if (illustType === 1 && pageCount > 1) return mangaPage();
            if (pageCount > 1) return multiImagesPage();
            return imagePage();
        }

        // 2) API取得失敗時のみ構造DOM特徴でフォールバック判定
        if (isUgoiraArtworkDom()) {
            return ugoiraPage();
        }
        const showAllBtn = getShowAllButton();
        if (showAllBtn) {
            return isMangaExpandButton(showAllBtn) ? mangaPage() : multiImagesPage();
        }
        if (getArtworkPageTargets(currentArtworkId).length > 1) {
            return multiImagesPage();
        }
        return imagePage();
    }

    // =========================================================================
    // 共通UIパーツ生成（一覧ボタン・チェックボックス・個別DLアイコン）
    // =========================================================================

    function createCommonButton(text) {
        let button = document.createElement('button');
        button.type = "button";
        button.style.border = "none";
        button.style.background = "none";
        button.style.marginLeft = "20px";
        button.style.fontSize = "x-small";
        button.style.fontWeight = "bold";
        button.style.color = "gray";
        button.style.cursor = "pointer";
        button.style.whiteSpace = "nowrap";
        button.style.flexShrink = "0";
        button.innerText = text;
        return button;
    }

    function createThreeButtons(element) {
        let button1 = createCommonButton("全選択");
        let button2 = createCommonButton("キャンセル");
        let button3 = createCommonButton("ダウンロード");
        button1.className = "button_to_eagle";
        button2.className = "button_to_eagle";
        button3.className = "button_to_eagle";
        button1.addEventListener("click", () => {
            $(".to_eagle", element).each((i, e) => { e.checked = true; });
        });
        button2.addEventListener("click", () => {
            $(".to_eagle", element).each((i, e) => { e.checked = false; });
        });
        button3.addEventListener("click", () => {
            const boxes = $(".to_eagle", element);
            if (boxes.length === 0) return;
            boxes.each((i, e) => {
                if (e.checked) {
                    const artUrl = resolveArtworkUrlFromControl(e);
                    if (artUrl) addToDownloadList(artUrl, DLMultiple);
                    e.checked = false;
                }
            });
            if (download_list.length > 0) {
                downloadList();
                button3.style.color = "rgb(0 150 250 / 70%)";
            }
        });
        return [button1, button2, button3];
    }

    // ページ範囲指定・自動ページ送り用ヘルパー（将来のコメントアウト解除時も安全に動作するよう保持）
    function waitForPageLoaded(lastFirst, callback) {
        return new Promise((resolve, reject) => {
            let timeControl = setInterval(() => {
                if (lastFirst === undefined) {
                    clearInterval(timeControl);
                    reject(lastFirst);
                    return;
                }
                let tmp = $(".to_eagle");
                if (tmp.length > 0 && tmp[0] != lastFirst) {
                    clearInterval(timeControl);
                    if (callback) {
                        resolve([tmp, callback(tmp)]);
                    } else {
                        resolve(tmp);
                    }
                }
            }, waitTime);
        });
    }

    function addThisPageToList() {
        let elements = $(".to_eagle");
        elements.each((i, e) => {
            const artUrl = resolveArtworkUrlFromControl(e);
            if (artUrl) addToDownloadList(artUrl, DLMultiple);
        });
        return downloadList();
    }

    async function addAllArtBetweenPages(start_page, end_page) {
        let page = new URLSearchParams(location.search).get("p") || "1";
        let elements = $(".to_eagle");
        if (page != start_page) {
            if (page != "1") {
                $(FIRST_PAGE)[0]?.click();
                elements = await waitForPageLoaded(elements[0]);
            }
            if (start_page != "1") {
                while (page != start_page) {
                    $(NEXT_PAGE)[0]?.click();
                    elements = await waitForPageLoaded(elements[0]);
                    page = new URLSearchParams(location.search).get("p") || "1";
                }
            }
        }
        for (let i = start_page; i < end_page; i++) {
            await addThisPageToList();
            $(NEXT_PAGE)[0]?.click();
            elements = await waitForPageLoaded(elements[0]);
        }
        await addThisPageToList();
    }

    function createMultiPageButton() {
        let pageCount = new URLSearchParams(location.search).get("p") || 1;
        let dl_page_between = document.createElement("div");
        // dl_page_between.innerHTML = `<button class="button_to_eagle" style="border: none; background: none; margin-left: 20px; font-size: x-small; font-weight: bold; color: gray; cursor: pointer; white-space: nowrap;">指定ページをダウンロード</button><input type="number" name="start_page" min="1" max="34" value="1"><a>-</a><input type="number" name="end_page" min="1" max="34" value="${pageCount}">`
        dl_page_between.style.cssText = "display: flex; align-items: center;";
        $("button", dl_page_between).click(() => {
            let start_page = Number($("input[name=start_page]").val());
            let end_page = Number($("input[name=end_page]").val());
            if (start_page > end_page) {
                alert("正しいページ範囲を入力してください！");
                return;
            }
            addAllArtBetweenPages(start_page, end_page);
        });
        return dl_page_between;
    }

    // チェックボックス生成
    function createCheckbox(artworkUrl) {
        let input_container = document.createElement("div");
        let checkbox = document.createElement("input");
        checkbox.setAttribute("class", "to_eagle");
        checkbox.setAttribute("type", "checkbox");
        if (artworkUrl) {
            checkbox.dataset.artworkUrl = artworkUrl;
        }
        input_container.appendChild(checkbox);
        input_container.style.position = "absolute";
        input_container.style.top = "0px";
        input_container.style.left = "0px";
        input_container.style.zIndex = 3;
        input_container.style.display = "flex";
        input_container.style.backgroundColor = "rgba(0,0,0,.1)";
        input_container.style.padding = "9px";
        input_container.addEventListener("click", (e) => {
            e.stopPropagation();
            if (e.target !== checkbox) {
                e.preventDefault();
            }
        });
        return input_container;
    }

    // サムネイル上の個別ダウンロードアイコン生成（USE_CHECK_BOX = false 時）
    function addDownloadButton(artworkUrl) {
        let pos = document.createElement("div");
        pos.style.zIndex = 3;
        let button = document.createElement("button");
        pos.appendChild(button);
        button.setAttribute("class", "dl_to_eagle");
        button.setAttribute("type", "button");
        button.setAttribute("title", "この画像をEagleに保存");
        if (artworkUrl) {
            button.dataset.artworkUrl = artworkUrl;
        }
        button.style.backgroundColor = "rgba(0,0,0,.1)";
        button.style.border = "none";
        button.style.cursor = "pointer";
        button.innerHTML = '<svg viewBox="0 0 120 120" style="width: 22px;height: 22px;stroke: white;fill: none;stroke-width: 10;"><polyline style="stroke: black; stroke-width: 15;" points="60,102 60,8"></polyline><polyline style="stroke: black; stroke-width: 15;" points="10,55 60,105 110,55"></polyline><polyline points="60,100 60,10"></polyline><polyline points="12,57 60,105 108,57"></polyline></svg>';
        button.addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const ready = await ensureEagleReady({ silent: false, refreshFolders: true });
            if (!ready) return;
            const targetUrl = resolveArtworkUrlFromControl(button);
            if (!targetUrl) return;
            const prevMode = run_mode;
            run_mode = "image";
            try {
                if (DLMultiple) {
                    const entries = await getImagesPage(targetUrl);
                    if (!entries || entries.length === 0) return;
                    const first = entries[0];
                    let targetFolderId = await getFolderId(first.author, first.authorId);
                    if (entries.length > 1) {
                        if (createSubfolder) {
                            const sub = await createFolder(first.artworkTitle, first.authorId, targetFolderId, true);
                            if (sub && sub.id) targetFolderId = sub.id;
                        }
                        const payload = { items: entries.map((x) => x.item) };
                        if (targetFolderId !== undefined) payload.folderId = targetFolderId;
                        if (await downloadAll(payload)) {
                            $("svg", button)[0].style.stroke = "gray";
                        }
                    } else {
                        if (targetFolderId !== undefined) first.item.folderId = targetFolderId;
                        if (await download(first.item)) {
                            $("svg", button)[0].style.stroke = "gray";
                        }
                    }
                } else {
                    const data = await getImagePage(targetUrl);
                    let dlFolderId = await getFolderId(data.author, data.authorId);
                    if (dlFolderId !== undefined) {
                        data.item.folderId = dlFolderId;
                    }
                    if (await download(data.item)) {
                        $("svg", button)[0].style.stroke = "gray";
                    }
                }
            } catch (err) {
                console.error("個別ダウンロード失敗:", err);
                alert("ダウンロードに失敗しました！");
            } finally {
                run_mode = prevMode;
            }
        });
        return pos;
    }
})();

// 設定メニュー登録
GM_registerMenuCommand("設定", updateConfig);

function updateConfig() {
    const dark = isDarkMode();
    config_div.style.background = dark ? "#1f1f1f" : "white";
    config_div.style.color = dark ? "#f5f5f5" : "#1f1f1f";
    if (config_div.style.display === "none") {
        config_div.style.display = "inline";
    } else {
        config_div.style.display = "none";
    }
}

function createConfigPage() {
    let config_div = document.createElement("div");

    function createNewConfig(text, type, value) {
        let p = document.createElement("p");
        let input = document.createElement("input");
        input.setAttribute("type", type);
        if (type === "text") {
            input.style.width = "100%";
            input.value = value;
            p.innerText = text;
            config_div.appendChild(p);
            config_div.appendChild(input);
        } else if (type === "number") {
            input.value = value;
            p.append(text);
            p.appendChild(input);
            config_div.appendChild(p);
        } else if (type === "checkbox") {
            input.style.marginLeft = "10px";
            input.checked = value;
            p.appendChild(input);
            p.append(text);
            config_div.appendChild(p);
        }
        return input;
    }

    function createSelection(info, name, values, display_names, selected) {
        let div = document.createElement("div");
        div.innerText = info;
        let selection = document.createElement("select");
        selection.name = name;
        div.appendChild(selection);
        for (let i in values) {
            let opt = document.createElement("option");
            opt.value = values[i];
            opt.innerText = display_names[i];
            if (values[i] == selected) {
                opt.setAttribute("selected", "");
            }
            selection.appendChild(opt);
        }
        config_div.appendChild(div);
        return selection;
    }

    // 真偽値設定
    let saveTags_input = createNewConfig("タグを保存する", "checkbox", saveTags);
    let tagAuthor_input = createNewConfig("タグに著者名を追加する", "checkbox", tagAuthor);
    let setModificationTime_input = createNewConfig("Eagleにインポートするときに、画像の投稿日を「追加日」として使用するかどうか", "checkbox", setModificationTime);
    let addToFavor_input = false; // createNewConfig("ダウンロードと同時にお気に入り登録する", "checkbox", addToFavor);
    let useCheckbox_input = false; // createNewConfig("画像ごとにダウンロードボタンを追加する代わりにチェックボックスを使用する", "checkbox", useCheckbox);
    let DLMultiple_input = createNewConfig("一括ダウンロードする場合は複数ページをダウンロードする", "checkbox", DLMultiple);
    let createSubfolder_input = createNewConfig("複数のページをダウンロードするときはサブフォルダを作成する", "checkbox", createSubfolder);
    // 選択式設定
    let tagTranslation_input = tagTranslation; // createSelection("タグの翻訳", "tagTrans", [0, 1, 2], ["オリジナルのみ保存", "翻訳のみ保存", "オリジナルと翻訳を保存"], tagTranslation);
    // 数値設定
    let waitTime_input = waitTime; // createNewConfig("一括ダウンロード時の待ち時間（単位：ms）", "number", waitTime);
    // テキスト設定
    let patt_input = createNewConfig("著者名の冗長な接尾辞を処理するための正規表現。一致する文字列は削除されます。：", "text", patt.source);
    let searchDirName_input = createNewConfig("親フォルダ名：\n（新規フォルダを作成する場合はフォルダ名を入力してください。同名のフォルダがある場合はそこに保存されます。空白の場合フォルダ作成はスキップされます。）", "text", searchDirName);
    let searchDirId_input = createNewConfig("親フォルダID：\n（通常、入力する必要はありません。入力すると、前の行の設定は無視されます。これは、特定のサブフォルダーに新しいフォルダーが作成されるように設定するために使用できます。）\n（eagle では、フォルダーを右クリックしてリンクをコピーすると、「eagle://folder/K4130PELEY5W9」のような文字列が表示されます。フォルダー ID は K4130PELEY5W9 の部分です。）", "text", searchDirId);
    let dirNameFormater_input = createNewConfig("新しいフォルダ名のフォーマット：\n利用可能な変数は ${authorName} と ${pid} です。 ", "text", dirNameFormater);

    let button_save = document.createElement("button");
    let button_cancel = document.createElement("button");
    button_save.innerText = "保存";
    button_cancel.innerText = "キャンセル";
    button_save.style.margin = "20px";
    button_cancel.style.margin = "20px";
    button_save.addEventListener("click", () => {
        saveTags = saveTags_input.checked;
        tagAuthor = tagAuthor_input.checked;
        setModificationTime = setModificationTime_input.checked;
        if (addToFavor_input && typeof addToFavor_input === "object" && "checked" in addToFavor_input) {
            addToFavor = addToFavor_input.checked;
        }
        if (useCheckbox_input && typeof useCheckbox_input === "object" && "checked" in useCheckbox_input) {
            useCheckbox = useCheckbox_input.checked;
        }
        DLMultiple = DLMultiple_input.checked;
        createSubfolder = createSubfolder_input.checked;
        patt = new RegExp(patt_input.value);
        searchDirName = searchDirName_input.value;
        searchDirId = searchDirId_input.value;
        dirNameFormater = dirNameFormater_input.value;
        if (tagTranslation_input && typeof tagTranslation_input === "object" && tagTranslation_input.selectedOptions) {
            tagTranslation = tagTranslation_input.selectedOptions[0].value;
        }
        if (waitTime_input && typeof waitTime_input === "object" && "value" in waitTime_input) {
            waitTime = waitTime_input.value;
        }
        GM_setValue("patt", patt.source);
        GM_setValue("saveTags", saveTags);
        GM_setValue("tagAuthor", tagAuthor);
        GM_setValue("tagTranslation", tagTranslation);
        GM_setValue("setModificationTime", setModificationTime);
        GM_setValue("addToFavor", addToFavor);
        GM_setValue("searchDirName", searchDirName);
        GM_setValue("searchDirId", searchDirId);
        GM_setValue("dirNameFormater", dirNameFormater);
        GM_setValue("useCheckbox", useCheckbox);
        GM_setValue("DLMultiple", DLMultiple);
        GM_setValue("waitTime", waitTime);
        GM_setValue("createSubfolder", createSubfolder);
        config_div.style.display = "none";
    });
    button_cancel.addEventListener("click", () => {
        config_div.style.display = "none";
    });
    config_div.appendChild(button_save);
    config_div.appendChild(button_cancel);
    config_div.style.position = "fixed";
    config_div.style.width = "80%";
    config_div.style.top = "15%";
    config_div.style.left = "10%";
    config_div.style.padding = "15px";
    config_div.style.border = "1px solid #777777";
    config_div.style.borderRadius = "5px";
    config_div.style.boxShadow = "-5px 5px 10px rgb(0 0 0 / 50%)";
    config_div.style.zIndex = "2147483647";
    const dark = isDarkMode();
    config_div.style.background = dark ? "#1f1f1f" : "white";
    config_div.style.color = dark ? "#f5f5f5" : "#1f1f1f";
    if (document.body) {
        document.body.appendChild(config_div);
    } else {
        window.addEventListener("DOMContentLoaded", () => document.body.appendChild(config_div));
    }
    config_div.style.display = "none";
    return config_div;
}
