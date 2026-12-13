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
// @icon		            https://www.pixiv.net/favicon.ico
// @version                 0.7.7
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

// 修复：未能正确捕获夜间模式；尝试删除作者名最后的接稿中；漫画模式的下载按键
// 新增：可自定义新建文件夹名格式；可设置多图自动创建子文件夹；可设置只保存翻译标签或只保存原始标签

// 更新设置项
// 不再使用！！请在打开pixiv的网页后，点击油猴插件，再点击本脚本下面的“更新设置”，在网页中添加的设置页面中修改并保存。后续更新将不会再清空设置
const PATT = / *[@＠◆■◇☆⭐️🌟🦇💎🔞🍅🌱🐻🍬：:\\\/].*/; // 处理作者名多余后缀的正则
const SAVE_TAGS = true; // 是否保存标签
const TAG_AUTHOR = true; // 是否将作者名加入标签
const TAG_TRANSLATION = 0; // 标签翻译处理方式，0：仅加入原标签；1：仅加入翻译标签；2：均加入标签
const SET_MODIFICATION_TIME = false; // 以圖片投稿時間作為Eagle匯入時的「加入日期」
const ADD_TO_FAVOR = false; // 下载时是否同时加入收藏
const DL_Multiple = true; // 通过缩略图下载时，下载多P
const CREATE_SUBFOLDER = true; // 多图时创建子文件夹
const SEARCH_DIR_NAME = ""; // 在需要创建新文件夹时，新建文件夹的父文件夹名，在引号内输入文件夹名。留空则直接创建
const SEARCH_DIR_ID = ""; // 一般无需填写，上一行所指定文件夹的id（eagle中选中文件夹右键复制链接，获得如‘eagle://folder/K4130PELEY5W9’字符串，文件夹id就是其中K4130PELEY5W9部分）。填写会忽略上一行设置，可用来设置新建文件夹创建到某个子文件夹中。
const DIR_NAME_FORMATER = "${authorName}" // 文件夹名称格式，默认为作者名，可用变量包括 ${authorName} 和 ${pid} 两个。
const USE_CHECK_BOX = true; // 为true时在每一张图上添加复选框代替下载键，此时下载键将移至图片所在区域上方标题处
const WAIT_TIME = 1000;
// 设置项结束

// 读取已存储设置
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
// 读取结束
// 尝试避免正则保存错误带来的后果
if(patt.source === "[object Object]"){
    patt = new RegExp(PATT);
    GM_setValue("patt", patt.source);
}

// Eagle支持不同功能的版本号
const edit_folder_info = 20210401; // 支持修改文件夹信息的版本build号
const create_child_folder = 20210806; // 支持创建子文件夹的版本build号

// 各種ページ要素セレクタ（現行DOMクラス＋構造セレクタによるフォールバック）
const PAGE_SELECTOR = "div.sc-aa16d79e-0, .sc-a57c16e6-0"; // Pixivトップ・ユーザー・検索等のサムネイル枠
const BUTTON_SELECTOR = "div.sc-a5c26f85-2, .sc-a6755c3a-1"; // チェックボックス方式のダウンロードボタン配置先
const NEW_ILLUST_BUTTON = ".sc-a0b4b67e-0"; // フォロー新着ページのボタン配置先
const RANK_PAGE_BUTTON = "nav.column-menu"; // 旧ランキングメニュー位置（新レイアウトは <ol> 上部に自動挿入）
const DL_ILLUST_BUTTON = "[data-ga4-label='bookmark_button'], .sc-iasfms-2"; // 個別ダウンロードアイコン配置先
const SHOW_ALL = "a[href$='/artworks'], a[href$='/illustrations']"; // ユーザーページ「すべて見る」ボタン
const FIRST_PAGE = "nav a[href*='p=1']:first"; // ページネーション最初のページ
const NEXT_PAGE = "nav a[href*='p=']:last"; // ページネーション次のページ

// ブックマーク
const BOOKMARKS_BUTTON = "div.sc-1u8zqt7-0"; // 管理收藏按键
const BDL_BUTTON_POS = "div.sc-13ywrd6-4"; // 管理收藏中下载按键位置
const OVER_BUTTON = ".sc-1ij5ui8-0"; // 管理收藏结束按键
const BOOKMARK_SELECT = "div[type=illust]"; // 管理收藏页图片选择器
const SELECT_URL = "span:first";
const SELECT_CHECK = "input[type='checkbox'], input.sc-8ggyxi-4";

// 作品詳細ページ
const BUTTON_POS = "main section section, .sc-965831fb-0, .sc-f2412021-0"; // ダウンロードボタンの場所
const PIC_SRC = "main figure a[href*='/img-original/']:not([data-page]), .sc-d1db5e52-3, .sc-dba767bd-3"; // 画像の場所
const SHOW_ALL_BUTTON = "button.sc-e8a6a7d6-0, .sc-9222a8f6-2"; // "すべてを見る"ボタン
const MANGA_SRC = "a[data-page][href*='/img-original/'], .gtm-expand-full-size-illust"; // 漫画の画像の場所
const READ_MANGA = "button.sc-e8a6a7d6-0, .sc-9222a8f6-2"; // "作品を読む"ボタン
const MANGA_POS = ".gtm-manga-viewer-close-icon, .sc-d1ff7b8c-2, .sc-39f884ba-7"; // 漫画を開いたページのダウンロードボタンの場所
const PIC_END = ".gtm-illust-work-scroll-finish-reading, .gtm-medium-work-expanded-view"; // 画像展開検知用要素
const UGO_SRC = "main figure canvas, .sc-6d2de923-1, .sc-tu09d3-1"; // うごイラ
const TAG_SELECTOR = "main figcaption footer ul > li, .sc-4673b1e3-1, .sc-1ae586a6-1"; // タグ
const AUTHOR = ".sc-5049302d-6, .sc-8f427104-6"; // 作者名
const POST_DATETIME = "main figcaption time[datetime], time[datetime], .sc-cd2988f0-1"; // 投稿日時

const HEADERS = {
    "referer": "https://www.pixiv.net/",
    "sec-fetch-dest": "image",
    "sec-fetch-mode": "no-cors",
    "sec-fetch-site": "cross-site",
};

// Eagle API 服务器位置
const EAGLE_SERVER_URL = "http://localhost:41595";
const EAGLE_APP_INFO_URL = `${EAGLE_SERVER_URL}/api/application/info`;
const EAGLE_IMPORT_API_URL = `${EAGLE_SERVER_URL}/api/item/addFromURL`;
const EAGLE_IMPORT_API_URLS = `${EAGLE_SERVER_URL}/api/item/addFromURLs`;
const EAGLE_CREATE_FOLDER_API_URL = `${EAGLE_SERVER_URL}/api/folder/create`;
const EAGLE_UPDATE_FOLDER_API_URL = `${EAGLE_SERVER_URL}/api/folder/update`;
const EAGLE_GET_FOLDERS_API_URL = `${EAGLE_SERVER_URL}/api/folder/list`;


// 全局变量
var folders = [];
var folders_need_create = []; // {author, pid}
var download_list = []; // {urls, allPage}
var data_list = {}; // {url: {data, author, authorId}}
var build_ver = ""; // Eagle build version
var run_mode = "else"; // "else" || "image" || "multi_images" || "manga" || "ugoira"

function isDarkMode(){
    const themeAttr = document.documentElement.getAttribute("data-theme");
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
const sleep = (delay) => {return new Promise((resolve) => {return setTimeout(resolve, delay)})}


(function(){
    'use strict';

    if (location.href.indexOf("pixiv.net") === -1) {
        console.log("This script only works on pixiv.net.");
        return;
    }

    // --- DOM・URL・API ヘルパー関数 ---

    // URLまたはパスから作品IDを抽出
    function extractIllustId(url) {
        if (!url) return null;
        const m = String(url).match(/\/artworks\/(\d+)/) || String(url).match(/[?&]illust_id=(\d+)/);
        return m ? m[1] : null;
    }

    // 作品URLを正規化（#1 等のハッシュを除去）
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

    // HTML文字列から改行を維持したプレーンテキストを取得
    function htmlToPlainText(htmlStr) {
        if (!htmlStr) return "";
        const replaced = String(htmlStr).replace(/<br\s*\/?>/gi, "\n");
        const temp = document.createElement("div");
        temp.innerHTML = replaced;
        return (temp.textContent || "").trim();
    }

    // DOM要素から改行を維持したテキストを取得
    function elementToPlainText(el) {
        if (!el) return "";
        return htmlToPlainText(el.innerHTML);
    }

    // 作品詳細ページのメインfigure（一覧ページのアイコンfigureやリンク内サムネイルfigureは除外）
    function getMainArtworkFigure() {
        const path = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, "");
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

    // 作品詳細ページのアクションバー（いいね・ブックマーク・シェアのsection）を取得
    function getArtworkToolbar() {
        const main = document.querySelector("main");
        if (!main) return null;
        const figure = getMainArtworkFigure();
        const sections = main.querySelectorAll("section");
        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            if (figure && !(figure.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_FOLLOWING)) {
                continue;
            }
            if (
                sec.querySelector("button.gtm-main-bookmark") ||
                sec.querySelector("a[href*='/bookmark_add.php']") ||
                sec.querySelector(".gtm-manga-replytree-modal-open") ||
                sec.querySelector("button svg")
            ) {
                return sec;
            }
        }
        return document.querySelector(".sc-965831fb-0, .sc-f2412021-0");
    }

    // 作品詳細ページの「すべてを見る / 作品を読む」ボタンを取得
    function getShowAllButton() {
        const toolbar = getArtworkToolbar();
        if (toolbar && toolbar.parentElement) {
            const children = toolbar.parentElement.children;
            for (let i = 0; i < children.length; i++) {
                if (children[i] !== toolbar && children[i].tagName === "BUTTON") {
                    return children[i];
                }
            }
        }
        return document.querySelector(SHOW_ALL_BUTTON);
    }

    // 「作品を読む」（マンガモード）ボタンかどうかを判定（日・中・英・韓対応）
    function isMangaExpandButton(btn) {
        if (!btn) return false;
        const text = (btn.textContent || "").trim();
        if (
            text === "すべてを見る" ||
            text === "查看全部" ||
            text === "Show all" ||
            text === "모두 보기"
        ) {
            return false;
        }
        if (
            text === "作品を読む" ||
            text === "阅读作品" ||
            text === "閱讀作品" ||
            text === "작품 읽기" ||
            /^read\b/i.test(text)
        ) {
            return true;
        }
        return text.includes("読") || text.includes("读");
    }

    // うごイラ判定
    function isUgoiraArtwork() {
        const fig = getMainArtworkFigure();
        if (fig && fig.querySelector("canvas")) return true;
        return document.querySelector(".sc-6d2de923-1, .sc-tu09d3-1") !== null;
    }

    // 作品詳細ページの元画像リンク一覧を取得
    function getArtworkImageLinks() {
        const fig = getMainArtworkFigure();
        if (fig) {
            const links = fig.querySelectorAll("a[href*='/img-original/']:not([data-page])");
            if (links.length > 0) return $(links);
        }
        return $(PIC_SRC);
    }

    // 作品詳細ページのダウンロードボタン用スタイルシートを注入（ボタン形状・折り返し防止・ダークモード対応）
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

    // 自動いいね＋ブックマーク（ADD_TO_FAVOR有効時）
    function triggerAutoFavor(toolbar) {
        if (!addToFavor) return;
        try {
            const root = toolbar || getArtworkToolbar() || document;
            const buttons = root.querySelectorAll("button:not(.eagle-artwork-dl-btn)");
            for (let i = 0; i < buttons.length; i++) {
                const btn = buttons[i];
                if (btn.closest(".eagle-artwork-btn-wrap")) continue;
                if (btn.classList.contains("gtm-main-bookmark")) continue;
                if (btn.getAttribute("aria-haspopup") === "true") continue;
                const svg = btn.querySelector("svg");
                const span = btn.querySelector("span");
                if ((svg && span && span.textContent.trim() !== "") || btn.classList.contains("_35vRH4a")) {
                    btn.click();
                    break;
                }
            }
            const bmk = document.querySelector("button.gtm-main-bookmark");
            if (bmk) bmk.click();
        } catch (e) {}
    }

    // サムネイル用リンクかどうか判定（タイトル文字列のみのリンクやメイン画像は除外）
    function isArtworkThumbnailLink(a) {
        if (!a || a.tagName !== "A") return false;
        const href = a.getAttribute("href") || "";
        if (!/\/artworks\/\d+/.test(href)) return false;
        const mainFig = getMainArtworkFigure();
        if (mainFig && mainFig.contains(a)) return false;
        if (!a.querySelector("img, figure")) return false;
        return true;
    }

    // サムネイルリンクからチェックボックスを配置する親ボックスを解決
    function resolveThumbnailBox(a) {
        const legacyRank = a.closest(".ranking-image-item");
        if (legacyRank) return legacyRank;
        const knownBox = a.closest("div.sc-aa16d79e-0, .sc-a57c16e6-0");
        if (knownBox) return knownBox;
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

    // チェックボックスまたはボタン要素から対応する作品URLを取得
    function resolveArtworkUrlFromControl(el) {
        if (!el) return "";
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
        return el.dataset && el.dataset.artworkUrl ? el.dataset.artworkUrl : "";
    }

    // Pixiv公式AJAX APIから作品メタデータを取得（#meta-preload-data 廃止対応）
    async function fetchPixivIllustAjax(illustId) {
        const resp = await fetch(`https://www.pixiv.net/ajax/illust/${illustId}`, {
            credentials: "same-origin",
            headers: { "accept": "application/json" }
        });
        if (!resp.ok) {
            throw new Error(`HTTP ${resp.status} fetching /ajax/illust/${illustId}`);
        }
        const json = await resp.json();
        if (json.error || !json.body) {
            throw new Error(json.message || "Invalid response from /ajax/illust");
        }
        return json.body;
    }

    // Pixiv公式AJAX APIから全ページ元画像URL一覧を取得
    async function fetchPixivIllustPagesAjax(illustId) {
        const resp = await fetch(`https://www.pixiv.net/ajax/illust/${illustId}/pages`, {
            credentials: "same-origin",
            headers: { "accept": "application/json" }
        });
        if (!resp.ok) {
            throw new Error(`HTTP ${resp.status} fetching /ajax/illust/${illustId}/pages`);
        }
        const json = await resp.json();
        if (json.error || !Array.isArray(json.body)) {
            throw new Error(json.message || "Invalid response from /ajax/illust/pages");
        }
        return json.body.map((p) => p.urls && p.urls.original).filter(Boolean);
    }

    // APIレスポンスからEagle用タグ配列を構築
    function extractTagsFromIllustData(illustData, author) {
        let tags = [];
        if (saveTags && illustData.tags && Array.isArray(illustData.tags.tags)) {
            for (let tag of illustData.tags.tags) {
                if (tag.translation && Object.keys(tag.translation).length > 0) {
                    if (tagTranslation != 1) {
                        tags.push(tag.tag);
                    }
                    if (tagTranslation != 0) {
                        for (let trans of Object.values(tag.translation)) {
                            if (trans) tags.push(trans);
                        }
                    }
                } else {
                    tags.push(tag.tag);
                }
            }
        }
        if (tagAuthor && author) {
            tags.push(author);
        }
        return tags;
    }

    function checkEagleStatus(){
        if (build_ver != "") return;
        // 获取应用版本
        GM_xmlhttpRequest({
            url: EAGLE_APP_INFO_URL,
            method: "GET",
            onload: function(response) {
                if(response.statusText !== "OK" && response.status !== 200){
                    console.log(`请检查eagle是否打开！`);
                    console.log(response);
                    alert("下载失败！")
                }
                else{
                    build_ver = JSON.parse(response.response).data.buildVersion;
                }
            }
        });
        // 获取文件夹列表
        GM_xmlhttpRequest({
            url: EAGLE_GET_FOLDERS_API_URL,
            method: "GET",
            redirect:'follow',
            onload: function(response) {
                if(response.status !== 200){
                    alert(`请检查eagle是否打开！`);
                    return;
                }
                folders = JSON.parse(response.response).data;
            }
        });
    }
    checkEagleStatus();

    // 侦听URL是否发生变化，代码来自 https://blog.csdn.net/liubangbo/article/details/103272393
    let _wr = function(type) {
        var orig = history[type];
        return function() {
            var rv = orig.apply(this, arguments);
            var e = new Event(type);
            e.arguments = arguments;
            window.dispatchEvent(e);
            return rv;
        };
    };
    history.pushState = _wr('pushState');
    history.replaceState = _wr('replaceState');
    window.addEventListener('replaceState', function() {
        main();
    });
    window.addEventListener('pushState', function() {
        main();
    });
    window.addEventListener('popstate', function() {
        main();
    });

    // DOM変化を監視して動的追加されるサムネイル・セクション・SPA遷移に追従
    let scanScheduled = false;
    function scheduleDomScan() {
        if (scanScheduled) return;
        scanScheduled = true;
        setTimeout(() => {
            scanScheduled = false;
            scanPageElements();
        }, 150);
    }

    if (document.body) {
        const domObserver = new MutationObserver(() => {
            scheduleDomScan();
        });
        domObserver.observe(document.body, { childList: true, subtree: true });
    }

    main();

    var waitingForRun; // URL发生变化时，在新页面调用的函数

    function main(){
        if (waitingForRun){
            waitingForRun();
            waitingForRun = undefined;
        }
        const path = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, "");

        if(path.startsWith("/bookmark_new_illust")){
            // 关注用户新作品
            waitForKeyElements(NEW_ILLUST_BUTTON, newIllustPage, true);
        }
        else if(path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php")){
            // 排行榜（旧レイアウト・新レイアウト両対応）
            if (useCheckbox) {
                waitForKeyElements(".ranking-image-item", (element)=>{
                    if (!element.prev().find(".to_eagle").length) {
                        element.before(createCheckbox());
                    }
                }, false);
            }
            rankingPage();
        }
        else if (path.startsWith("/users/")){
            // 用户主页通用
            waitForKeyElements(BUTTON_SELECTOR, userPage, true, undefined, true);
        }

        // 新版页面・構造ベース汎用スキャン
        waitForKeyElements(BUTTON_POS, setMode, false);
        scanPageElements();
    }

    // 現行Pixivの全ページ構造に対応するサムネイル＆一括ボタン注入スキャン
    function scanPageElements() {
        const path = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, "");

        // 1. 作品詳細ページのボタン確認（SPA遷移時の再マウント含む）
        if (/^\/artworks\/\d+/.test(path)) {
            const toolbar = getArtworkToolbar();
            if (toolbar) {
                setMode();
            }
        }

        // 2. ランキングページのツールバー注入（新旧両対応）
        if (path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php")) {
            rankingPage();
        }

        // 3. すべての作品サムネイルにチェックボックスまたは個別DLボタンを追加
        const isUgoiraRanking = (path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php")) && location.search.indexOf("content=ugoira") !== -1;
        if (!isUgoiraRanking) {
            const links = document.querySelectorAll("a[href*='/artworks/']");
            for (let i = 0; i < links.length; i++) {
                const a = links[i];
                if (!isArtworkThumbnailLink(a)) continue;
                const box = resolveThumbnailBox(a);
                if (!box) continue;
                if (useCheckbox) {
                    if (box.classList && box.classList.contains("ranking-image-item")) {
                        if (!(box.previousElementSibling && box.previousElementSibling.querySelector && box.previousElementSibling.querySelector(".to_eagle"))) {
                            box.before(createCheckbox(normalizeArtworkUrl(a.href)));
                        }
                        continue;
                    }
                    if (!box.querySelector(".to_eagle")) {
                        const cs = window.getComputedStyle(box);
                        if (cs && cs.position === "static") {
                            box.style.position = "relative";
                        }
                        box.prepend(createCheckbox(normalizeArtworkUrl(a.href)));
                    }
                } else {
                    if (!box.querySelector(".dl_to_eagle")) {
                        const bmkPos = box.querySelector(DL_ILLUST_BUTTON);
                        if (bmkPos && bmkPos.parentElement) {
                            bmkPos.parentElement.appendChild(addDownloadButton(normalizeArtworkUrl(a.href)));
                        } else {
                            const cs = window.getComputedStyle(box);
                            if (cs && cs.position === "static") {
                                box.style.position = "relative";
                            }
                            box.appendChild(addDownloadButton(normalizeArtworkUrl(a.href)));
                        }
                    }
                }
            }
        }

        // 4. チェックボックス方式の時、各サムネイル一覧セクションのヘッダーへ「全選択 / キャンセル / ダウンロード」を追加
        if (useCheckbox && !(path.startsWith("/ranking.php") || path.startsWith("/ranking_area.php"))) {
            mountSectionToolbars();
        }
    }

    // 一覧セクションを検出し、重複なく一括操作ボタンを配置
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

        // (a) <section> ベースのリスト（トップページ、フォロー新着、ユーザーホーム、関連作品等）
        const sections = document.querySelectorAll("section");
        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            if (mainFig && sec.contains(mainFig)) {
                // 作品詳細ページのメインsection内にある「作者の他の作品」ブロックを個別に検出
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

        // (b) タグ検索ページ等の [data-ga4-label="works_content"]
        const worksContents = document.querySelectorAll("div[data-ga4-label='works_content']");
        for (let i = 0; i < worksContents.length; i++) {
            const wc = worksContents[i];
            if (isInsideMountedScope(wc, seenScopes)) continue;
            if (wc.querySelector("a[href*='/artworks/'] img, a[href*='/artworks/'] figure")) {
                const h = findHeaderInScope(wc) || wc.firstElementChild;
                registerScope(wc, h, wc.firstElementChild);
            }
        }

        // (c) <section> を持たないユーザーイラスト/マンガ/ブックマーク一覧 (ul > li a[href*="/artworks/"])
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
                bar.style.cssText = "display: flex; align-items: center; margin: 8px 0;";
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
            if (seenScopes.has(cur) || cur.dataset.eagleToolbarMounted === "1") return true;
            cur = cur.parentElement;
        }
        return false;
    }

    function findHeaderInScope(scopeEl) {
        const explicit = scopeEl.querySelector(`${BUTTON_SELECTOR}, ${NEW_ILLUST_BUTTON}`);
        if (explicit) return explicit;
        const headings = scopeEl.querySelectorAll("h2, h3");
        for (let i = 0; i < headings.length; i++) {
            const h = headings[i];
            if (h.closest("li") || h.closest("figcaption")) continue;
            if (h.parentElement && h.parentElement !== scopeEl) {
                return h.parentElement;
            }
            return h;
        }
        return null;
    }

    function findHeaderBeforeList(container, listEl) {
        const explicit = container.querySelector(`${BUTTON_SELECTOR}, ${NEW_ILLUST_BUTTON}`);
        if (explicit && (explicit.compareDocumentPosition(listEl) & Node.DOCUMENT_POSITION_FOLLOWING)) {
            return explicit;
        }
        const headings = container.querySelectorAll("h2, h3");
        for (let i = 0; i < headings.length; i++) {
            const h = headings[i];
            if (h.closest("li") || h.closest("figcaption")) continue;
            if (h.compareDocumentPosition(listEl) & Node.DOCUMENT_POSITION_FOLLOWING) {
                return (h.parentElement && !h.parentElement.contains(listEl)) ? h.parentElement : h;
            }
        }
        return null;
    }

    function download(data){
        // console.log(data);
        if(!data) return;
        GM_xmlhttpRequest({
            url: EAGLE_IMPORT_API_URL,
            method: "POST",
            data: JSON.stringify(data),
            onload: function(response) {
                if(response.statusText !== "OK" && response.status !== 200){
                    console.log(`请检查eagle是否打开！`);
                    console.log(response);
                    console.log(data);
                    alert("下载失败！")
                }
            }
        });
    }

    // 为确保不反复创建文件夹以及网站报错429，先将所有待下载数据保存到列表
    function addToDownloadList(url, allPage = false){
        url = normalizeArtworkUrl(url);
        if (!url || url in data_list) return;
        if (download_list.some((entry) => entry.url === url)) return;
        download_list.push({url, allPage});
    }

    async function parseDownloadList(){
        let count = 0;
        for(let page_num in download_list){
            let url = download_list[page_num]["url"];
            let allPage = download_list[page_num]["allPage"];
            let data /* [{data, author, authorId}] */;
            await sleep(waitTime);
            try {
                if (allPage){
                    data = await getImagesPage(url);
                    if (data && data.length > 0) {
                        await getFolderId(data[0].author, data[0].authorId);
                        data_list[url] = data;
                        count += data.length;
                    }
                }
                else{
                    data = await getImagePage(url);
                    if (data) {
                        getFolderId(data.author, data.authorId).then((dlFolderId)=>{
                            if(dlFolderId === undefined){
                                console.log(`创建文件夹失败！artist: ${data.author}, id: ${data.authorId}`)
                            }
                        });
                        data_list[url] = [data];
                        count += 1;
                    }
                }
                console.log(`已解析${Number(page_num) + 1}个链接，共${count}个项目`);
            } catch (e) {
                console.error(`解析失败: ${url}`, e);
            }
        }
        download_list = [];
        return count;
    }

    async function downloadList(){
        if (build_ver === ""){
            alert(`请检查eagle是否打开！`);
            checkEagleStatus();
            return;
        }
        if (download_list.length === 0) return;
        const prevMode = run_mode;
        run_mode = "else";
        console.log("开始解析下载列表");
        let items_num = await parseDownloadList();
        console.log("解析完成");
        console.log(`需要创建文件夹：${folders_need_create.length}`);
        for(let folder of folders_need_create){
            console.log(folder);
            await createFolder(folder.author, folder.pid);
        }
        console.log(`文件夹创建完成！开始下载，共${items_num}项`);
        for(let url in data_list){
            for (let data of data_list[url]){
                getFolderId(data.author, data.authorId).then((dlFolderId)=>{
                    if(dlFolderId === undefined){
                        console.log("创建文件夹失败！尝试直接下载……")
                    }
                    else{
                        data.item.folderId = dlFolderId;
                    }
                    download(data.item);
                });
            }
        }
        data_list = {};
        folders_need_create = [];
        run_mode = prevMode;
    }

    function downloadAll(data){
        console.log(data);
        if(!data || !data.items || data.items.length === 0) return;
        GM_xmlhttpRequest({
            url: EAGLE_IMPORT_API_URLS,
            method: "POST",
            data: JSON.stringify(data),
            onload: function(response) {
                if(response.statusText !== "OK" && response.status !== 200){
                    alert("下载失败！");
                    console.log(`请检查eagle是否打开！`);
                    console.log(response);
                }
            }
        });
    }

    // 网站改版后页面通用样式
    function newPageCommon(element){
        const scope = element ? (element[0] || element) : document.querySelector("section");
        if (!scope) return;
        if(useCheckbox){
            if (scope.dataset && (scope.dataset.eagleToolbarMounted === "1" || scope.querySelector(".button_to_eagle"))) {
                return;
            }
            const header = findHeaderInScope(scope);
            if (header) {
                let [button1, button2, button3] = createThreeButtons(scope);
                header.appendChild(button1);
                header.appendChild(button2);
                header.appendChild(button3);
                if (scope.dataset) scope.dataset.eagleToolbarMounted = "1";
            }
        }else{
            waitForKeyElements(PAGE_SELECTOR,(elem)=>{
                if (elem.find(".dl_to_eagle").length === 0) {
                    elem.find(DL_ILLUST_BUTTON).append(addDownloadButton());
                }
            }, true);
        }
    }

    // 收藏页面
    function bookmarksPage(element){
        $(".sc-1dg0za1-7", element).text("下载/管理收藏")
        function bookmarkAppendButton(){
            let button = document.createElement("div");
            button.className = "sc-1ij5ui8-0 QihHO sc-13ywrd6-7 tPCje";
            button.setAttribute("aria-disabled", "false");
            button.setAttribute("role", "button");
            if(isDarkMode()){
                button.innerHTML='<div aria-disabled="false" class="sc-4a5gah-0 hCTOkT"><div class="sc-4a5gah-1 kHyYuA">ダウンロード</div></div>';
            }
            else{
                button.innerHTML='<div aria-disabled="false" class="sc-4a5gah-0 bmIdgb"><div class="sc-4a5gah-1 kHyYuA">ダウンロード</div></div>';
            }
            button.addEventListener("click", ()=>{
                if (build_ver === ""){
                    checkEagleStatus();
                }
                let count = $(BOOKMARK_SELECT).length;
                $(BOOKMARK_SELECT).each((index, elem)=>{
                    let e = $(SELECT_CHECK, elem)[0];
                    if(e && e.checked){
                        const toAttr = $(SELECT_URL, elem).attr("to") || $( elem ).find("a[href*='/artworks/']").attr("href");
                        if (toAttr) {
                            addToDownloadList("https://www.pixiv.net" + toAttr.replace(/^https?:\/\/www\.pixiv\.net/, ""), DLMultiple);
                        }
                        if(--count === 0){
                            downloadList();
                        }
                        e.checked = false;
                    }
                    else if(--count === 0){
                        downloadList();
                    }
                })
            });
            $(BDL_BUTTON_POS).append(button);
            $(PAGE_SELECTOR+":first").click();
            $(PAGE_SELECTOR+":first").click();
            $(OVER_BUTTON+":last").click(()=>{
                waitForKeyElements(BOOKMARKS_BUTTON, bookmarksPage, true);
            });
        }
        element.click(()=>{
            setTimeout(bookmarkAppendButton, 10);
        })
    }

    // 关注用户新作品页
    function newIllustPage(){
        let element = document.querySelector("section") || document.body;
        if(useCheckbox){
            const targetHeader = document.querySelector(NEW_ILLUST_BUTTON) || findHeaderInScope(element);
            if (targetHeader && !element.querySelector(".button_to_eagle")) {
                let [button1, button2, button3] = createThreeButtons(element);
                targetHeader.appendChild(button1);
                targetHeader.appendChild(button2);
                targetHeader.appendChild(button3);
                let dl_page_between = createMultiPageButton();
                targetHeader.appendChild(dl_page_between);
                if (element.dataset) element.dataset.eagleToolbarMounted = "1";
            }
        }
        scanPageElements();
    }

    // 用户作品页
    function userPage(){
        const cleanPath = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?(?=\/)/i, "").replace(/\/+$/, "");
        let page = cleanPath.split("/").slice(3).join("/").split("?")[0];
        let pageCount = new URLSearchParams(location.search).get("p") || undefined;
        let button;
        if (page === "request" || page === "artworks"){
            // button = createCommonButton("全作品をダウンロード");
        }
        else if (page === "illustrations"){
            // button = createCommonButton("すべてのイラストをダウンロード");
        }
        else if (page === "manga"){
            // button = createCommonButton("すべてのマンガをダウンロード");
        }
        else if (page === "bookmarks/artworks"){
            // button = createCommonButton("全作品をダウンロード");
            // waitForKeyElements(BOOKMARKS_BUTTON, bookmarksPage, true);
            // waitForKeyElements(".button_to_eagle", (e)=>{e.css("display", "none")}, true);
            // waitForKeyElements(".to_eagle", (e)=>{e.parent().css("display", "none")}, true);
        }
        else{
            // 个人主页，通用スキャン側に委譲
            scanPageElements();
            return;
        }
        let section = document.querySelector("section") || document.querySelector("div.sc-e967f3f1-0")?.parentElement || document.body;
        if (button) {
            button.addEventListener("click", ()=>{
                if (build_ver == ""){
                    checkEagleStatus();
                }
                if (!confirm("该操作将下载当前筛选结果中的全部内容，下载过程中会自动翻页，确认继续？")) return;
                if (page === undefined){
                    $(SHOW_ALL)[0]?.click();
                }
                else if(pageCount && pageCount != "1"){
                    $(FIRST_PAGE)[0]?.click();
                }
                waitForPageLoaded(undefined, addAllArtToList);
                button.style.color = "rgb(0 150 250 / 70%)";
            });
            $(BUTTON_SELECTOR, section).append(button);
        }
        let dl_page_between = createMultiPageButton();
        // ===Add here===
        newPageCommon(section);
        scanPageElements();
        // ==============
        $(BUTTON_SELECTOR, section).append(dl_page_between);
    }

    // 排行榜（旧 nav.column-menu レイアウトと現行 <ol> レイアウトの両対応）
    function rankingPage(){
        if(!useCheckbox || document.URL.search("content=ugoira") !== -1){
            return;
        }
        const legacyNav = $(RANK_PAGE_BUTTON)[0];
        const modernList = document.querySelector("ol");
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
        button1.innerHTML = '<a style="cursor: pointer;color: #258fb8;padding: 10px;background: none;border: none;font-weight: bold;">全選択</a>';
        let button2 = document.createElement("li");
        button2.innerHTML = '<a style="cursor: pointer;color: #258fb8;padding: 10px;background: none;border: none;font-weight: bold;">キャンセル</a>';
        let button3 = document.createElement("li");
        button3.innerHTML = '<a style="cursor: pointer;color: #258fb8;padding: 10px;background: none;border: none;font-weight: bold;">ダウンロード</a>';

        const getRankingCheckboxes = () => {
            if (modernList && !legacyNav) {
                return $(".to_eagle", modernList);
            }
            return $(".to_eagle");
        };

        button1.addEventListener("click", ()=>{
            getRankingCheckboxes().each((i,e)=>{
                e.checked = true;
            });
        });
        button2.addEventListener("click", ()=>{
            getRankingCheckboxes().each((i,e)=>{
                e.checked = false;
            });
        });
        button3.addEventListener("click", ()=>{
            if (build_ver === ""){
                checkEagleStatus();
            }
            const boxes = getRankingCheckboxes();
            let count = boxes.length;
            if (count === 0) return;
            boxes.each((i,e)=>{
                if(e.checked){
                    const artUrl = resolveArtworkUrlFromControl(e);
                    if (artUrl) {
                        addToDownloadList(artUrl, DLMultiple);
                    }
                    if(--count === 0){
                        downloadList();
                    }
                    e.checked = false;
                }
                else if(--count === 0){
                    downloadList();
                }
            });
            $("a", button3).css("color", "rgb(0 150 250 / 70%)");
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

    // 画像詳細ページ
    function setMode(){
        const currentArtworkId = extractIllustId(location.pathname);
        if (!currentArtworkId) return;

        // 描画中の作品IDがURLと一致しているか確認（SPA遷移直後の古いDOM誤判定を防止）
        const renderedMarker = document.querySelector("main figcaption [data-ga4-label='work_content'][data-ga4-entity-id]");
        if (renderedMarker) {
            const entityId = renderedMarker.getAttribute("data-ga4-entity-id") || "";
            const m = entityId.match(/^illust\/(\d+)$/);
            if (m && m[1] !== currentArtworkId) {
                return;
            }
        }

        const toolbar = getArtworkToolbar();
        if (!toolbar) return;

        // 同一作品に対して既にボタンを配置済みならスキップ、別作品へのSPA遷移なら古いボタンをクリア
        if (toolbar.dataset.eagleArtworkId === currentArtworkId && toolbar.querySelector(".eagle-artwork-btn-wrap")) {
            return;
        }
        toolbar.querySelectorAll(".eagle-artwork-btn-wrap").forEach((el) => el.remove());
        toolbar.dataset.eagleArtworkId = currentArtworkId;

        // 単一の画像
        function imagePage(){
            run_mode = "image";
            async function getImageData(){
                let image = getArtworkImageLinks()[0]; // 単一画像リンク
                let imageUrl = image ? image.href : "";
                let [name, annotation, tags, author, id, modificationTime] = getCommonInfo();
                if (!imageUrl || !id) {
                    try {
                        const illustData = await fetchPixivIllustAjax(currentArtworkId);
                        if (!imageUrl) imageUrl = illustData.urls && illustData.urls.original;
                        if (!name || name === document.title) name = illustData.title || illustData.illustTitle || name;
                        if (!annotation) annotation = htmlToPlainText(illustData.description || illustData.illustComment || "");
                        if (!id) id = illustData.userId;
                        if (!author) author = authorTrim(illustData.userName || illustData.userAccount || "");
                        if (tags.length === 0) tags = extractTagsFromIllustData(illustData, author);
                        if (setModificationTime && !modificationTime && illustData.createDate) {
                            modificationTime = Date.parse(illustData.createDate);
                        }
                    } catch (e) {
                        console.error(e);
                    }
                }
                if(!imageUrl){
                    alert("下载失败！");
                    return [null, null, null];
                }
                let data = {
                    "url": imageUrl,
                    "name": name,
                    "website": document.URL,
                    "tags": tags,
                    "annotation": annotation,
                    "modificationTime": modificationTime,
                    "headers": HEADERS
                };
                return [data, author, id];
            }

            let button = createNormalButton("ダウンロード");
            toolbar.appendChild(button);
            button.addEventListener("click", async function(){
                if (build_ver === ""){
                    checkEagleStatus();
                }
                triggerAutoFavor(toolbar);
                let [data, author, id] = await getImageData();
                if (!data) return;
                let dlFolderId = await getFolderId(author, id);
                if(dlFolderId === undefined){
                    console.log("创建文件夹失败！尝试直接下载……");
                }
                else{
                    data.folderId = dlFolderId;
                }
                download(data);
                changeStyle(button);
            });
        }

        async function getImagesData(images){
            let urls = [];
            if (images && images.length > 1) {
                images.each((index, el) => {
                    if (el && el.href) urls.push(el.href);
                });
            } else {
                // 未展開状態（「すべてを見る」押下前）や仮想スクロール時はAJAXから全ページ取得
                try {
                    urls = await fetchPixivIllustPagesAjax(currentArtworkId);
                } catch (e) {
                    if (images && images.length > 0) {
                        images.each((index, el) => {
                            if (el && el.href) urls.push(el.href);
                        });
                    }
                }
            }
            if(urls.length === 0){
                alert("下载失败！");
                return [null, null, null, null];
            }
            let data = {"items":[]};
            let [name, annotation, tags, author, id, modificationTime] = getCommonInfo();
            if (!id) {
                try {
                    const illustData = await fetchPixivIllustAjax(currentArtworkId);
                    id = illustData.userId;
                    author = author || authorTrim(illustData.userName || illustData.userAccount || "");
                    if (!name || name === document.title) name = illustData.title || illustData.illustTitle || name;
                    if (tags.length === 0) tags = extractTagsFromIllustData(illustData, author);
                } catch (e) {}
            }
            urls.forEach((href, index) => {
                data.items.push({
                    "url": href,
                    "name": name + `_${index}`,
                    "website": document.URL,
                    "annotation": annotation,
                    "tags": tags,
                    "modificationTime": modificationTime,
                    "headers": HEADERS
                });
            });
            return [data, author, id, name];
        }

        function getSelectData(){
            // メイン作品のfigure内に限定し、ページ下部の関連作品チェックボックス混入を防止
            const fig = getMainArtworkFigure();
            let checkbox = fig ? $(".to_eagle", fig) : $("main figure .to_eagle");
            let [name, annotation, tags, author, id, modificationTime] = getCommonInfo();
            let data = {"items":[]};
            checkbox.each((index, element)=>{
                if(element.checked === true){
                    const linkEl = element.parentElement ? element.parentElement.nextElementSibling : null;
                    const href = linkEl && linkEl.href ? linkEl.href : resolveArtworkUrlFromControl(element);
                    if (!href) return;
                    data.items.push({
                        "url": href,
                        "name": name + `_${index}`,
                        "website": document.URL,
                        "annotation": annotation,
                        "tags": tags,
                        "modificationTime": modificationTime,
                        "headers": HEADERS
                    });
                }
            });
            return [data, author, id, name];
        }

        // 複数画像イラスト
        function multiImagesPage(){
            run_mode = "multi_images";
            let button = createNormalButton("ダウンロード");
            toolbar.appendChild(button);
            button.addEventListener("click", async () => {
                if (build_ver === ""){
                    checkEagleStatus();
                }
                triggerAutoFavor(toolbar);
                let [data, author, id, name] = await getImagesData(getArtworkImageLinks());
                if (!data) return;
                let dlFolderId = await getFolderId(author, id);
                if(data.items.length > 1 && createSubfolder){
                    let sub = await createFolder(name, id, dlFolderId, true);
                    dlFolderId = sub.id;
                }
                if(dlFolderId === undefined){
                    console.log("创建文件夹失败！尝试直接下载……");
                }
                else{
                    data.folderId = dlFolderId;
                }
                downloadAll(data);
                changeStyle(button);
            });
            let added = false;
            function changeButton(){
                if(added) return;
                added = true;
                $("span", button)[0].innerText = "すべてをダウンロード";
                let button2 = createNormalButton("選択した画像をダウンロード");
                toolbar.appendChild(button2);
                button2.addEventListener("click", async () => {
                    let [data, author, id, name] = getSelectData();
                    if (!data || data.items.length === 0) return;
                    let dlFolderId = await getFolderId(author, id);
                    if(data.items.length > 1 && createSubfolder){
                        let sub = await createFolder(name, id, dlFolderId, true);
                        dlFolderId = sub.id;
                    }
                    if (dlFolderId === undefined) {
                        console.log("创建文件夹失败！尝试直接下载……");
                    }
                    else {
                        data.folderId = dlFolderId;
                    }
                    downloadAll(data);
                    changeStyle(button2);
                });

                function addImagesCheckbox(){
                    let imgs = getArtworkImageLinks();
                    imgs.each((index, element)=>{
                        if (element.previousElementSibling && element.previousElementSibling.querySelector && element.previousElementSibling.querySelector(".to_eagle")) {
                            return;
                        }
                        if (element.parentElement) {
                            const cs = window.getComputedStyle(element.parentElement);
                            if (cs && cs.position === "static") {
                                element.parentElement.style.position = "relative";
                            }
                        }
                        element.before(createCheckbox());
                    });
                }
                addImagesCheckbox();
                waitForKeyElements("main figure a[href*='/img-original/']:not([data-page])", () => {
                    if (extractIllustId(location.pathname) === currentArtworkId) {
                        addImagesCheckbox();
                    }
                }, false);
            }

            let clickpos = getArtworkImageLinks();
            if(clickpos.length !== 0){
                clickpos[0].addEventListener("click", changeButton);
            }
            const showAllBtn = getShowAllButton();
            if(showAllBtn){
                showAllBtn.addEventListener("click", changeButton);
            }
            const bmkBtn = toolbar.querySelector(".gtm-main-bookmark");
            if(bmkBtn){
                bmkBtn.addEventListener("click", changeButton);
            }
            // 既に展開済みの場合は即時チェックボックスモードを有効化
            if (clickpos.length > 1) {
                changeButton();
            }
        }

        // 漫画
        function mangaPage(){
            run_mode = "manga";
            let button = createNormalButton("ダウンロード");
            toolbar.appendChild(button);
            button.addEventListener("click", async () => {
                if (build_ver === ""){
                    checkEagleStatus();
                }
                triggerAutoFavor(toolbar);
                let [data, author, id, name] = await getImagesData(getArtworkImageLinks());
                if (!data) return;
                let dlFolderId = await getFolderId(author, id);
                if(data.items.length > 1 && createSubfolder){
                    let sub = await createFolder(name, id, dlFolderId, true);
                    dlFolderId = sub.id;
                }
                if(dlFolderId === undefined){
                    console.log("创建文件夹失败！尝试直接下载……");
                }
                else{
                    data.folderId = dlFolderId;
                }
                downloadAll(data);
                changeStyle(button);
            });
            let added = false;
            function createButtons(){
                if(added) return;
                added = true;
                function createMangaButton(name){
                    let button = document.createElement("button");
                    button.className = "sc-1qrul0z-0 bWWzsr eagle-manga-dl-btn";
                    button.type = "button";
                    button.style.cssText = "display: inline-flex; align-items: center; gap: 4px; background: none; border: none; color: inherit; cursor: pointer; font-weight: bold; padding: 4px 8px; white-space: nowrap; flex-shrink: 0;";
                    button.innerHTML = `<svg viewBox="0 0 48 48" width="28" height="28" style="fill: currentColor; flex-shrink: 0;"><path fill-rule="evenodd" clip-rule="evenodd" d="M31.4142 26.5858C32.1953 27.3668 32.1953 28.6332 31.4142 29.4142L25.4142 35.4142C24.6332 36.1953 23.3668 36.1953 22.5858 35.4142C21.8047 34.6332 21.8047 33.3668 22.5858 32.5858L28.5858 26.5858C29.3668 25.8047 30.6332 25.8047 31.4142 26.5858Z"></path><path fill-rule="evenodd" clip-rule="evenodd" d="M16.5858 26.5858C17.3668 25.8047 18.6332 25.8047 19.4142 26.5858L25.4142 32.5858C26.1953 33.3668 26.1953 34.6332 25.4142 35.4142C24.6332 36.1953 23.3668 36.1953 22.5858 35.4142L16.5858 29.4142C15.8047 28.6332 15.8047 27.3668 16.5858 26.5858Z"></path><path d="M22 14C22 12.8954 22.8954 12 24 12V12C25.1046 12 26 12.8954 26 14L26 34C26 35.1046 25.1046 36 24 36V36C22.8954 36 22 35.1046 22 34L22 14Z"></path></svg>`;
                    let span = document.createElement("span");
                    span.style.whiteSpace = "nowrap";
                    span.innerText = name;
                    button.appendChild(span);
                    return button;
                }
                let button1 = createMangaButton("すべてをダウンロード");
                button1.addEventListener("click", async () => {
                    let [data, author, id, name] = await getImagesData($(MANGA_SRC));
                    if (!data) return;
                    let dlFolderId = await getFolderId(author, id);
                    if(data.items.length > 1 && createSubfolder){
                        let sub = await createFolder(name, id, dlFolderId, true);
                        dlFolderId = sub.id;
                    }
                    if (dlFolderId === undefined) {
                        console.log("创建文件夹失败！尝试直接下载……");
                    }
                    else {
                        data.folderId = dlFolderId;
                    }
                    downloadAll(data);
                    button1.style.color = "#0096fa";
                });

                function addButtons(){
                    const closeIcon = document.querySelector(".gtm-manga-viewer-close-icon");
                    const viewerPos = (closeIcon && closeIcon.parentElement) || document.querySelector(".sc-39f884ba-7, .sc-d1ff7b8c-2");
                    if (viewerPos && !viewerPos.querySelector(".eagle-manga-dl-btn")) {
                        viewerPos.appendChild(button1);
                    }
                }
                waitForKeyElements(MANGA_POS, addButtons, true);
            }
            let clickpos = getArtworkImageLinks();
            if(clickpos.length !== 0){
                clickpos[0].addEventListener("click", createButtons);
            }
            const showAllBtn = getShowAllButton();
            if(showAllBtn){
                showAllBtn.addEventListener("click", createButtons);
            }
        }

        // うごイラ
        function ugoiraPage(){
            run_mode = "ugoira";
            console.log("暂无法处理动图！");
        }

        function changeStyle(buttonWrapper){
            buttonWrapper.classList.add("_1vHxmVH");
            const btn = buttonWrapper.querySelector("button") || buttonWrapper;
            btn.classList.add("eagle-downloaded");
            btn.style.color = "#0096fa";
            btn.style.borderColor = "#0096fa";
        }

        function createNormalButton(text){
            ensureArtworkButtonStyles();
            let button = document.createElement('div');
            button.setAttribute('class', 'sc-181ts2x-01 eagle-artwork-btn-wrap');
            button.setAttribute('style', 'margin-right: 16px; display: inline-flex; align-items: center; flex: 0 0 auto; flex-shrink: 0;');
            const dark = isDarkMode();
            const darkCls = dark ? " eagle-dark" : "";
            const inlineFallback = dark
                ? "display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 9999px; border: 1px solid rgba(255,255,255,0.22); background-color: rgba(255,255,255,0.10); color: #f5f5f5; font-size: 12px; font-weight: 700; line-height: 1; white-space: nowrap; word-break: keep-all; flex: 0 0 auto; flex-shrink: 0; cursor: pointer;"
                : "display: inline-flex; align-items: center; justify-content: center; height: 32px; padding: 0 16px; border-radius: 9999px; border: 1px solid rgba(0,0,0,0.14); background-color: rgba(0,0,0,0.05); color: #1f1f1f; font-size: 12px; font-weight: 700; line-height: 1; white-space: nowrap; word-break: keep-all; flex: 0 0 auto; flex-shrink: 0; cursor: pointer;";
            button.innerHTML = `<button type="button" class="eagle-artwork-dl-btn${darkCls}" style="${inlineFallback}"><span class="_3uX7m3X" style="white-space: nowrap; display: inline-block; line-height: 1;">${text}</span></button>`;
            return button;
        }

        if(isUgoiraArtwork()){
            return ugoiraPage();
        }
        const showAllBtn = getShowAllButton();
        if(showAllBtn){
            if(!isMangaExpandButton(showAllBtn)){
                return multiImagesPage();
            }
            else{
                return mangaPage();
            }
        }
        // 既に複数画像が展開されている場合
        if (getArtworkImageLinks().length > 1) {
            return multiImagesPage();
        }
        return imagePage();
    }

    // 等待页面加载完成
    function waitForPageLoaded(lastFirst, callback){
        return new Promise((resolve, reject) => {
            let timeControl = setInterval(()=>{
                if (lastFirst === undefined){
                    clearInterval(timeControl);
                    reject(lastFirst);
                    return;
                }
                let tmp = $(".to_eagle");
                if (tmp.length > 0 && tmp[0] != lastFirst){
                    clearInterval(timeControl);
                    if (callback){
                        resolve([tmp, callback(tmp)]);
                    }
                    else{
                        resolve(tmp);
                    }
                }
            }, waitTime);
        });
    }

    function addThisPageToList(){
        let elements = $(".to_eagle");
        let count = elements.length;
        console.log("从", document.URL,"获取到", count, "个作品链接");
        elements.each((i,e)=>{
            const artUrl = resolveArtworkUrlFromControl(e);
            if (artUrl) addToDownloadList(artUrl, DLMultiple);
            if(--count === 0){
                downloadList().then(()=>{
                    console.log(document.URL, "解析完成");
                })
            }
        });
    }

    async function addAllArtBetweenPages(start_page, end_page){
        console.log(`准备下载第${start_page}页到第${end_page}页内容`);
        let page = new URLSearchParams(location.search).get("p") || "1";
        let elements = $(".to_eagle");
        if (page != start_page){
            if (page != "1"){
                $(FIRST_PAGE)[0]?.click();
                elements = await waitForPageLoaded(elements[0]);
            }
            if (start_page != "1"){
                console.log(`将从第1页开始翻页至第${start_page}页`);
                while (page != start_page){
                    $(NEXT_PAGE)[0]?.click();
                    elements = await waitForPageLoaded(elements[0]);
                    page = new URLSearchParams(location.search).get("p") || "1";
                }
            }
        }
        for (let i = start_page; i < end_page; i++){
            console.log(`开始解析第${i}页`);
            addThisPageToList();
            $(NEXT_PAGE)[0]?.click();
            elements = await waitForPageLoaded(elements[0]);
        }
        addThisPageToList();
    }

    function addAllArtToList(elements){
        let count = elements.length;
        console.log("从", document.URL,"获取到", count, "个作品链接");
        elements.each((i,e)=>{
            const artUrl = resolveArtworkUrlFromControl(e);
            if (artUrl) addToDownloadList(artUrl, true);
            if(--count === 0){
                downloadList().then(() => {
                    let nextpage = $(NEXT_PAGE)[0];
                    if (nextpage === undefined || nextpage.hidden){
                        console.log("全部页面解析完成");
                    }
                    else{
                        nextpage.click();
                        waitForPageLoaded(elements[0], addAllArtToList);
                    }
                });
            }
        });
    }

    // 获取文件夹id
    async function getFolderId(author, pid){
        // 搜索同名或注释中包含有pid信息的文件夹
        function searchFolder(folderList, author, pid){
            if (!Array.isArray(folderList)) return undefined;
            for(let folder of folderList){
                let description = folder.description;
                description = description ? description.match(/(?<=pid ?[:=] ?)\d+/) : "";
                if((description && description[0] === String(pid)) || folder.name === author){
                    if(description){
                        if(description[0] !== String(pid)){
                            continue;
                        }
                    }
                    else{
                        let d = "";
                        for(let s of (folder.description || "").split("\n")){
                            if(!/^ *pid ?[:=] ?/.test(s)){
                                d += "\n" + s;
                            }
                        }
                        updateFolder({
                            "folderId": folder.id,
                            "newDescription":`pid = ${pid}${d}`
                        });
                        folder.description = `pid = ${pid}${d}`;
                    }
                    return folder;
                }
            }
            for(let folder of folderList){
                if (Array.isArray(folder.children) && folder.children.length > 0) {
                    let target = searchFolder(folder.children, author, pid);
                    if(target) return target;
                }
            }
            return undefined;
        }

        if(!pid){
            console.log("获取用户id失败！");
        }
        if(!author && !pid) return;
        let dlFolder;
        if(folders){
            if(searchDirName === ""){
                dlFolder = searchFolder(folders, author, pid);
            }
            else{
                for(let folder of folders){
                    if(folder.name === searchDirName){
                        if(searchDirId === ""){
                            searchDirId = folder.id;
                        }
                        dlFolder = searchFolder(folder.children, author, pid);
                    }
                    else{
                        let description = folder.description?.match(/(?<=pid ?[:=] ?)\d+/);
                        if((description && description[0] === String(pid)) || folder.name === author){
                            if(description){
                                if(description[0] !== String(pid)){
                                    continue;
                                }
                            }
                            else{
                                let d = "";
                                for(let s of (folder.description || "").split("\n")){
                                    if(!/^ *pid ?[:=] ?/.test(s)){
                                        d += "\n" + s;
                                    }
                                }
                                updateFolder({
                                    "folderId": folder.id,
                                    "newDescription":`pid = ${pid}${d}`
                                });
                                folder.description = `pid = ${pid}${d}`;
                            }
                            dlFolder = folder;
                            break;
                        }
                    }
                }
            }
        }
        else{
            console.log("获取文件夹信息失败！");
            alert("下载失败！");
            return;
        }
        if(!dlFolder){
            if(run_mode == "else"){
                if(folders_need_create){
                    for(let f of folders_need_create){
                        if(String(f.pid) === String(pid)){
                            return undefined;
                        }
                    }
                }
                folders_need_create.push({author, pid});
                return undefined;
            }
            else{
                dlFolder = await createFolder(author, pid);
            }
        }
        return dlFolder?.id;
    }

    // 创建文件夹
    function createFolder(authorName, pid, parentFolderId, subfolder=false){
        if (build_ver == ""){
            checkEagleStatus();
        }
        let folderName = dirNameFormater.replaceAll(/\$\{authorName\}/g, authorName).replaceAll(/\$\{pid\}/g, pid);
        if(subfolder){
            folderName = authorName;
        }
        return new Promise((resolve, reject) => {
            parentFolderId = parentFolderId || searchDirId;
            if(parentFolderId === ""){
                parentFolderId = undefined;
            }
            GM_xmlhttpRequest({
                url: EAGLE_CREATE_FOLDER_API_URL,
                method: "POST",
                data: JSON.stringify({ folderName: folderName, parent: parentFolderId }),
                onload: function(response) {
                    var result = JSON.parse(response.response);
                    if (result.status === "success" && result.data && result.data.id) {
                        updateFolder({
                            "folderId":result.data.id,
                            "newDescription":`pid = ${pid}`
                        });
                        folders.push({
                            id: result.data.id,
                            name: folderName,
                            description: `pid = ${pid}`,
                            children: []
                        });
                        return resolve(result.data);
                    }
                    else{
                        console.log(`请检查eagle是否打开！`);
                        alert("文件夹创建失败！");
                        return reject();
                    }
                }
            })
        })
    }

    // 更新文件夹信息
    function updateFolder(data){
        if(Number(build_ver) < edit_folder_info){
            return;
        }
        GM_xmlhttpRequest({
            url: EAGLE_UPDATE_FOLDER_API_URL,
            method: "POST",
            data: JSON.stringify(data),
            onload: function(response) {
                if(response.statusText !== "OK" && response.status !== 200){
                    console.log(`请检查eagle是否打开！`);
                    console.log(response);
                    console.log(data);
                    alert("下载失败！");
                }
            }
        });
    }

    // 格式化作者名，删除多余后缀，为避免误伤，同时匹配到多次不作处理
    function authorTrim(author){
        if (!author) return "";
        author = author.replace(/\s*(?:リクエスト募集中|リクエストお休み中)$/, "");
        let test = author.match(patt);
        if(test && test.length === 1){
            let tmp = author.replace(test[0],"");
            author = tmp === "" ? author : tmp;
        }
        // 删掉末尾的“接稿中” / “リクエスト募集中” / “リクエストお休み中”
        author = author.replace(/\s*(?:リクエスト募集中|リクエストお休み中|接稿中)$/, "");
        return author.trim();
    }

    function getCommonInfo(){
        // タイトルを取得（構造セレクタ優先＋旧クラスフォールバック）
        let titleEl = document.querySelector("main figcaption h1") || document.getElementsByClassName("sc-5b89aae2-3")[0] || document.getElementsByClassName("sc-d4cbc2e2-3")[0];
        let name = titleEl ? titleEl.textContent : document.title;

        // キャプション（説明文）を取得（main figcaption 内に限定し作者プロフィール誤取得を防止）
        let annotationElement = document.querySelector("main figcaption [id^='expandable-paragraph-']") || document.querySelector(".sc-fae7cc48-0 [id^='expandable-paragraph-']");
        let annotation = annotationElement ? elementToPlainText(annotationElement) : "";

        // タグと翻訳タグを取得
        let tags = [];
        if(saveTags){
            let tagItems = document.querySelectorAll("main figcaption footer ul > li");
            if (tagItems.length === 0) {
                tagItems = document.querySelectorAll(TAG_SELECTOR);
            }
            $(tagItems).each((index, elem)=>{
                $("a", elem).each((i, tag)=>{
                    if((i == 0 && tagTranslation != 1) || (i == 1 && tagTranslation != 0)){
                        if(tag.textContent) tags.push(tag.textContent);
                    }
                });
            });
        }

        // 作者名とユーザーIDを取得（aside / main 内の h2 構造セレクタ＋旧クラスフォールバック）
        let author = "";
        let id = "";
        const authorCandidates = document.querySelectorAll("aside h2 a[data-gtm-value][href*='/users/'], main h2 a[data-gtm-value][href*='/users/'], aside section a[data-gtm-value][href*='/users/']");
        let avatarTitleFallback = "";
        for (let i = 0; i < authorCandidates.length; i++) {
            const link = authorCandidates[i];
            if (!id) {
                id = link.getAttribute("data-gtm-value") || ((link.getAttribute("href") || "").match(/\/users\/(\d+)/) || [])[1] || "";
            }
            const roleImg = link.querySelector("[role='img'][title]");
            if (roleImg) {
                if (!avatarTitleFallback) {
                    avatarTitleFallback = roleImg.getAttribute("title") || "";
                }
                continue;
            }
            const firstDiv = link.querySelector("div");
            const txt = (firstDiv ? firstDiv.textContent : link.textContent || "").trim();
            if (txt) {
                author = txt;
                id = link.getAttribute("data-gtm-value") || id;
                break;
            }
        }
        if (!author) {
            const legacyAuthor = $(AUTHOR).first();
            if (legacyAuthor.length) {
                author = legacyAuthor.find("div").first().text() || legacyAuthor.text();
                id = id || legacyAuthor.attr("data-gtm-value") || "";
            } else if (avatarTitleFallback) {
                author = avatarTitleFallback;
            }
        }
        author = authorTrim(author);
        if(tagAuthor && author){
            tags.push(author);
        }

        // 投稿日時を取得
        let modificationTime = null;
        if(setModificationTime){
            const dtAttr = $(POST_DATETIME).first().attr("datetime");
            if (dtAttr) {
                modificationTime = Date.parse(dtAttr);
            }
        }

        return [name, annotation, tags, author, id, modificationTime];
    }

    function createCommonButton(text){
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

    // 创建全选、取消、下载三个按键
    function createThreeButtons(element){
        let button1 = createCommonButton("全選択");
        let button2 = createCommonButton("キャンセル");
        let button3 = createCommonButton("ダウンロード");
        button1.className = "button_to_eagle";
        button2.className = "button_to_eagle";
        button3.className = "button_to_eagle";
        button1.addEventListener("click", ()=>{
            $(".to_eagle", element).each((i,e)=>{
                e.checked = true;
            });
        });
        button2.addEventListener("click", ()=>{
            $(".to_eagle", element).each((i,e)=>{
                e.checked = false;
            });
        });
        button3.addEventListener("click", ()=>{
            if (build_ver == ""){
                checkEagleStatus();
            }
            const boxes = $(".to_eagle", element);
            let count = boxes.length;
            if (count === 0) return;
            boxes.each((i,e)=>{
                if(e.checked){
                    const artUrl = resolveArtworkUrlFromControl(e);
                    if (artUrl) {
                        addToDownloadList(artUrl, DLMultiple);
                    }
                    if(--count === 0){
                        downloadList();
                    }
                    e.checked = false;
                }
                else if(--count === 0){
                    downloadList();
                }
            });
            button3.style.color = "rgb(0 150 250 / 70%)";
        });
        return [button1, button2, button3];
    }

    // 
    function createMultiPageButton(){
        let pageCount = new URLSearchParams(location.search).get("p") || 1;
        let dl_page_between = document.createElement("div");
        // dl_page_between.innerHTML = `<button class="button_to_eagle" style="border: none; background: none; margin-left: 20px; font-size: x-small; font-weight: bold; color: gray; cursor: pointer;">指定ページをダウンロード</button><input type="number" name="start_page" min="1" max="34" value="1"><a>-</a><input type="number" name="end_page" min="1" max="34" value="${pageCount}">`
        dl_page_between.style.cssText = "display: flex; align-items: center;";
        $("button", dl_page_between).click(()=>{
            if (build_ver === ""){
                checkEagleStatus();
            }
            let start_page = Number($("input[name=start_page]").val());
            let end_page = Number($("input[name=end_page]").val());
            if (start_page > end_page){
                alert("请输入正确页码区间！");
                return;
            }
            addAllArtBetweenPages(start_page, end_page);
        });
        return dl_page_between;
    }

    // 创建选择框
    function createCheckbox(artworkUrl){
        let input_container = document.createElement("div");
        let checkbox = document.createElement("input");
        checkbox.setAttribute("class","to_eagle");
        checkbox.setAttribute("type","checkbox");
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

    // 创建每张图片上的下载图标
    function addDownloadButton(artworkUrl){
        let pos = document.createElement("div");
        pos.style.zIndex = 3;
        let button = document.createElement("button");
        pos.appendChild(button);
        button.setAttribute("class","dl_to_eagle iPGEIN");
        button.setAttribute("type", "button");
        button.setAttribute("title", "下载这张图到Eagle");
        if (artworkUrl) {
            button.dataset.artworkUrl = artworkUrl;
        }
        button.style.backgroundColor = "rgba(0,0,0,.1)";
        button.style.border = "none";
        button.style.cursor = "pointer";
        button.innerHTML = '<svg viewBox="0 0 120 120" style="width: 22px;height: 22px;stroke: white;fill: none;stroke-width: 10;"><polyline style="stroke: black; stroke-width: 15;" points="60,102 60,8"></polyline><polyline style="stroke: black; stroke-width: 15;" points="10,55 60,105 110,55"></polyline><polyline points="60,100 60,10"></polyline><polyline points="12,57 60,105 108,57"></polyline></svg>';
        button.addEventListener("click", (e)=>{
            e.preventDefault();
            e.stopPropagation();
            if (build_ver === ""){
                checkEagleStatus();
            }
            const targetUrl = resolveArtworkUrlFromControl(button) || (pos.parentElement && pos.parentElement.previousSibling && pos.parentElement.previousSibling.href);
            if (!targetUrl) return;
            getImagePage(targetUrl).then(async (data /** item, author, authorId **/)=>{
                console.log(data);
                let dlFolderId = await getFolderId(data.author, data.authorId);
                if(dlFolderId === undefined){
                    console.log("创建文件夹失败！尝试直接下载……");
                }
                else{
                    data.item.folderId = dlFolderId;
                }
                download(data.item);
                $("svg", button)[0].style.stroke = "gray";
            });
        });
        return pos;
    }

    // 作品URLから単一（1ページ目）の画像情報を取得（Next.js化による #meta-preload-data 廃止に対応）
    async function getImagePage(url){
        const canonicalUrl = normalizeArtworkUrl(url);
        const illustId = extractIllustId(canonicalUrl);
        if (!illustId) {
            throw new Error(`Invalid Pixiv artwork URL: ${url}`);
        }
        const illustData = await fetchPixivIllustAjax(illustId);
        let author = authorTrim(illustData.userName || illustData.userAccount || "");
        let authorId = String(illustData.userId || "");
        if(!authorId){
            console.log("获取用户id失败！");
            console.log(illustData);
        }
        let modificationTime = null;
        if(setModificationTime && illustData.createDate){
            modificationTime = Date.parse(illustData.createDate);
        }
        let item = {
            "website": canonicalUrl,
            "url": illustData.urls.original,
            "name": illustData.title || illustData.illustTitle || "",
            "annotation": htmlToPlainText(illustData.description || illustData.illustComment || ""),
            "tags": extractTagsFromIllustData(illustData, author),
            "modificationTime": modificationTime,
            "headers": HEADERS
        };
        return {item, author, authorId};
    }

    // 作品URLから全ページの画像情報を取得（ページごとに拡張子が異なる作品にも対応）
    async function getImagesPage(url){
        await sleep(waitTime);
        const canonicalUrl = normalizeArtworkUrl(url);
        const illustId = extractIllustId(canonicalUrl);
        if (!illustId) {
            throw new Error(`Invalid Pixiv artwork URL: ${url}`);
        }
        const illustData = await fetchPixivIllustAjax(illustId);
        let pageUrls = [];
        if (illustData.pageCount > 1) {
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

        let author = authorTrim(illustData.userName || illustData.userAccount || "");
        let authorId = String(illustData.userId || "");
        if(!authorId){
            console.log("获取用户id失败！");
            console.log(illustData);
        }
        let modificationTime = null;
        if(setModificationTime && illustData.createDate){
            modificationTime = Date.parse(illustData.createDate);
        }
        const commonTags = extractTagsFromIllustData(illustData, author);
        const commonTitle = illustData.title || illustData.illustTitle || "";
        const commonAnnotation = htmlToPlainText(illustData.description || illustData.illustComment || "");

        let items = pageUrls.map((pageUrl) => ({
            item: {
                "website": canonicalUrl,
                "url": pageUrl,
                "name": commonTitle,
                "annotation": commonAnnotation,
                "tags": commonTags,
                "modificationTime": modificationTime,
                "headers": HEADERS
            },
            author,
            authorId
        }));
        return items;
    }
})();


// @require                 https://gist.github.com/raw/2625891/waitForKeyElements.js
// 因外部链接无法通过油猴检测，将源代码复制粘贴在这
// 进行了修改，添加了参数bCallOnce，为true时仅在选择元素出现时，调用一次actionFunction，不再为每个元素分别调用，且不再传回任何参数
function waitForKeyElements (
    selectorTxt,
    actionFunction,
    bWaitOnce=false,
    iframeSelector=undefined,
    bCallOnce=false
) {
    var targetNodes, btargetsFound;

    if (typeof iframeSelector == "undefined")
        targetNodes     = $(selectorTxt);
    else
        targetNodes     = $(iframeSelector).contents ()
                                           .find (selectorTxt);

    if (targetNodes  &&  targetNodes.length > 0) {
        btargetsFound   = true;
        if(bCallOnce){
            var alreadyFound = targetNodes.data ('alreadyFound')  ||  false;

            if (!alreadyFound) {
                var cancelFound     = actionFunction ();
                if (cancelFound)
                    btargetsFound   = false;
                else
                    targetNodes.data ('alreadyFound', true);
            }
        }
        else{
            targetNodes.each ( function () {
                var jThis        = $(this);
                var alreadyFound = jThis.data ('alreadyFound')  ||  false;

                if (!alreadyFound) {
                    var cancelFound     = actionFunction (jThis);
                    if (cancelFound)
                        btargetsFound   = false;
                    else
                        jThis.data ('alreadyFound', true);
                }
            } );
        }
    }
    else {
        btargetsFound   = false;
    }

    var controlObj      = waitForKeyElements.controlObj  ||  {};
    var controlKey      = selectorTxt.replace (/[^\w]/g, "_");
    var timeControl     = controlObj [controlKey];

    if (btargetsFound  &&  bWaitOnce  &&  timeControl) {
        clearInterval (timeControl);
        delete controlObj [controlKey]
    }
    else {
        if ( ! timeControl) {
            timeControl = setInterval ( function () {
                    waitForKeyElements (    selectorTxt,
                                            actionFunction,
                                            bWaitOnce,
                                            iframeSelector,
                                            bCallOnce
                                        );
                },
                200
            );
            controlObj [controlKey] = timeControl;
        }
    }
    waitForKeyElements.controlObj   = controlObj;
}


// 脚本设置选项
GM_registerMenuCommand("設定", updateConfig);

function updateConfig(){
    const dark = isDarkMode();
    config_div.style.background = dark ? "#1f1f1f" : "white";
    config_div.style.color = dark ? "#f5f5f5" : "#1f1f1f";
    if (config_div.style.display === "none"){
        config_div.style.display = "inline";
    }
    else{
        config_div.style.display = "none";
    }
}

function createConfigPage(){
    let config_div = document.createElement("div");

    function createNewConfig(text, type, value){
        let p = document.createElement("p");
        let input = document.createElement("input");
        input.setAttribute("type", type);
        if(type === "text"){
            input.style.width = "100%";
            input.value = value;
            p.innerText = text;
            config_div.appendChild(p);
            config_div.appendChild(input);
        }
        else if(type === "number"){
            input.value = value;
            p.append(text);
            p.appendChild(input);
            config_div.appendChild(p);
        }
        else if(type === "checkbox"){
            input.style.marginLeft = "10px";
            input.checked = value;
            p.appendChild(input);
            p.append(text);
            config_div.appendChild(p);
        }
        return input;
    }
    function createSelection(info, name, values, display_names, selected){
        let div = document.createElement("div");
        div.innerText = info;
        let selection = document.createElement("select");
        selection.name = name;
        div.appendChild(selection);
        for (let i in values){
            let opt = document.createElement("option");
            opt.value = values[i];
            opt.innerText = display_names[i];
            if(values[i] == selected){
                opt.setAttribute("selected", "");
            }
            selection.appendChild(opt);
        }
        config_div.appendChild(div);
        return selection;
    }
    // 布尔值
    let saveTags_input = createNewConfig("タグを保存する", "checkbox", saveTags);
    let tagAuthor_input = createNewConfig("タグに著者名を追加する", "checkbox", tagAuthor);
    let setModificationTime_input = createNewConfig("Eagleにインポートするときに、画像の投稿日を「追加日」として使用するかどうか", "checkbox", setModificationTime);
    let addToFavor_input = false //createNewConfig("ダウンロードと同時にお気に入り登録する", "checkbox", addToFavor);
    let useCheckbox_input = false //createNewConfig("画像ごとにダウンロードボタンを追加する代わりにチェックボックスを使用する", "checkbox", useCheckbox);
    let DLMultiple_input = createNewConfig("一括ダウンロードする場合は複数ページをダウンロードする", "checkbox", DLMultiple);
    let createSubfolder_input = createNewConfig("複数のページをダウンロードするときはサブフォルダを作成する", "checkbox", createSubfolder);
    // 单选
	let tagTranslation_input = tagTranslation //createSelection("タグの翻訳", "tagTrans", [0, 1, 2], ["オリジナルのみ保存", "翻訳のみ保存", "オリジナルと翻訳を保存"], tagTranslation);
    // 整型
	let waitTime_input = waitTime //createNewConfig("一括ダウンロード時の待ち時間（单位：ms）", "number", waitTime);
    // 文本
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
    button_save.addEventListener("click", ()=>{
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
    button_cancel.addEventListener("click",()=>{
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
