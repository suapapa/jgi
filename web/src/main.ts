import "@fontsource/ibm-plex-sans-kr/400.css";
import "@fontsource/ibm-plex-sans-kr/500.css";
import "@fontsource/ibm-plex-sans-kr/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./style.css";
import { marked } from "marked";
import DOMPurify from "dompurify";

interface GalleryInfo {
  key: string;
  name: string;
  short_name: string;
  market_label: string;
  url: string;
}

interface ReportEntry {
  slug: string;
  filename: string;
  start_date: string;
  end_date: string;
  title: string;
  mtime: number;
  size: number;
  gallery: string;
  gallery_name: string;
  gallery_short_name: string;
  market_label: string;
}

interface ReportPayload {
  content: string;
  fear_greed_score?: number;
  gallery?: string;
  gallery_name?: string;
  gallery_short_name?: string;
  market_label?: string;
}

const PAGE_SIZE = 10;

const app = document.getElementById("app")!;

function slugFromPath(): string | null {
  const m = location.pathname.match(/^\/reports\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** 목록 화면의 선택된 탭 (?gallery=tenbagger). */
function galleryFromQuery(): string | null {
  return new URLSearchParams(location.search).get("gallery");
}

/** 목록 화면의 현재 페이지 (?page=2, 1 이상 정수). */
function pageFromQuery(): number {
  const raw = new URLSearchParams(location.search).get("page");
  const n = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

function listHref(galleryKey?: string | null, page?: number): string {
  const params = new URLSearchParams();
  if (galleryKey) params.set("gallery", galleryKey);
  if (page && page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

const KST: Intl.DateTimeFormatOptions = { timeZone: "Asia/Seoul" };

function fmtDate(ts: number): string {
  return new Date(ts * 1000).toLocaleString("ko-KR", {
    ...KST,
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** Legacy reports used server-local (UTC) time without a zone label. */
function normalizeGeneratedAt(md: string): string {
  return md.replace(
    /^_생성:\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})(?!\s+KST)_$/m,
    (_, date, time) => {
      const utc = new Date(`${date}T${time}Z`);
      const kst = utc
        .toLocaleString("sv-SE", { ...KST, hour12: false })
        .replace("T", " ");
      return `_생성: ${kst} KST_`;
    },
  );
}

function renderFearGreedGauge(score: number, marketLabel: string): string {
  const startAngle = -Math.PI;
  const endAngle = 0;
  const angle = startAngle + (endAngle - startAngle) * (score / 100);
  const cx = 150;
  const cy = 150;
  const radius = 120;
  const pointerX = cx + radius * Math.cos(angle);
  const pointerY = cy + radius * Math.sin(angle);

  const createSegment = (start: number, end: number, color: string) => {
    const startRad = -Math.PI + (start / 100) * Math.PI;
    const endRad = -Math.PI + (end / 100) * Math.PI;
    const x1 = cx + radius * Math.cos(startRad);
    const y1 = cy + radius * Math.sin(startRad);
    const x2 = cx + radius * Math.cos(endRad);
    const y2 = cy + radius * Math.sin(endRad);
    const largeArc = end - start > 50 ? 1 : 0;
    return `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z" fill="${color}" opacity="0.9"/>`;
  };

  const segments = [
    createSegment(0, 20, "#c41e1e"),
    createSegment(20, 40, "#f07178"),
    createSegment(40, 60, "#e6c07b"),
    createSegment(60, 80, "#3dd68c"),
    createSegment(80, 100, "#1a7d5a"),
  ];

  return `
    <div class="gauge-container">
      <div class="gauge-header">
        <span class="gauge-title">공포와 탐욕 지수</span>
        <span class="gauge-subtitle">${escapeHtml(marketLabel)}</span>
      </div>
      <div class="gauge-content">
        <div class="gauge-value">
          <span class="gauge-number">${score.toFixed(1)}</span>
          <span class="gauge-label">현재 지수</span>
        </div>
        <div class="gauge-visual">
          <svg viewBox="0 0 300 180" class="gauge-svg" role="img" aria-label="공포와 탐욕 지수: ${score.toFixed(1)}점 (${escapeHtml(marketLabel)})">
            ${segments.join("")}
            <path d="M ${cx + 4 * Math.cos(angle - Math.PI / 2)} ${cy + 4 * Math.sin(angle - Math.PI / 2)}
                     L ${pointerX} ${pointerY}
                     L ${cx + 4 * Math.cos(angle + Math.PI / 2)} ${cy + 4 * Math.sin(angle + Math.PI / 2)} Z"
                  fill="#e8ecf4" style="filter: drop-shadow(0 1px 3px rgba(0,0,0,0.3))"/>
            <circle cx="${cx}" cy="${cy}" r="6" fill="#e8ecf4"/>
            <circle cx="${cx}" cy="${cy}" r="2" fill="#121820"/>
          </svg>
        </div>
        <div class="gauge-legend">
          <div class="legend-row">
            <div class="legend-item"><span class="legend-color" style="background: #c41e1e;"></span><span class="legend-text">극단적 공포</span></div>
            <div class="legend-item"><span class="legend-color" style="background: #f07178;"></span><span class="legend-text">공포</span></div>
            <div class="legend-item"><span class="legend-color" style="background: #e6c07b;"></span><span class="legend-text">중립</span></div>
            <div class="legend-item"><span class="legend-color" style="background: #3dd68c;"></span><span class="legend-text">탐욕</span></div>
            <div class="legend-item"><span class="legend-color" style="background: #1a7d5a;"></span><span class="legend-text">극단적 탐욕</span></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function api<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin" });
  if (res.status === 401) {
    throw new Error("인증이 필요합니다. 브라우저 로그인 창을 확인하세요.");
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json() as Promise<T>;
}

function renderShell(inner: string): void {
  app.innerHTML = `
    <header class="site-header">
      <a href="/" class="brand">
        <img src="/assets/brand-mark.png" alt="JGI" class="brand-mark" width="44" height="44" />
        <span class="brand-text">
          <span class="brand-name">DC인사이드 주식 갤 민심</span>
          <span class="brand-sub">JGI Sentiment Index</span>
        </span>
      </a>
    </header>
    <main class="main">${inner}</main>
    <footer class="site-footer">
      <p>자동 수집, LLM 요약. 투자 참고용.</p>
      <p class="footer-copy">© Homin Lee <a href="mailto:i@homin.dev">i@homin.dev</a></p>
    </footer>
  `;
}

function renderTabs(
  galleries: GalleryInfo[],
  active: string,
  counts: Record<string, number>,
): string {
  const tabs = galleries
    .map((g) => {
      const isActive = g.key === active;
      const count = counts[g.key] ?? 0;
      return `
        <a class="tab${isActive ? " is-active" : ""}"
           href="${listHref(g.key)}"
           role="tab"
           aria-selected="${isActive}"
           data-gallery="${escapeHtml(g.key)}">
          <span class="tab-label">${escapeHtml(g.short_name)}</span>
          <span class="tab-count">${count}</span>
        </a>
      `;
    })
    .join("");
  return `<nav class="tabs" role="tablist" aria-label="갤러리 선택">${tabs}</nav>`;
}

function buildPageItems(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, total, current]);
  if (current - 1 > 1) pages.add(current - 1);
  if (current + 1 < total) pages.add(current + 1);
  if (current <= 3) {
    pages.add(2);
    pages.add(3);
    pages.add(4);
  } else if (current >= total - 2) {
    pages.add(total - 1);
    pages.add(total - 2);
    pages.add(total - 3);
  }
  const sorted = Array.from(pages).sort((a, b) => a - b);
  const items: (number | "ellipsis")[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      items.push("ellipsis");
    }
    items.push(sorted[i]);
  }
  return items;
}

function renderPagination(
  galleryKey: string,
  currentPage: number,
  totalPages: number,
): string {
  if (totalPages <= 1) return "";

  const prev =
    currentPage > 1
      ? `<a class="page-btn page-nav" href="${listHref(galleryKey, currentPage - 1)}" rel="prev" aria-label="이전 페이지">‹ 이전</a>`
      : `<span class="page-btn page-nav is-disabled" aria-disabled="true">‹ 이전</span>`;

  const next =
    currentPage < totalPages
      ? `<a class="page-btn page-nav" href="${listHref(galleryKey, currentPage + 1)}" rel="next" aria-label="다음 페이지">다음 ›</a>`
      : `<span class="page-btn page-nav is-disabled" aria-disabled="true">다음 ›</span>`;

  const nums = buildPageItems(currentPage, totalPages)
    .map((item) => {
      if (item === "ellipsis") {
        return `<span class="page-ellipsis" aria-hidden="true">…</span>`;
      }
      if (item === currentPage) {
        return `<span class="page-btn page-num is-active" aria-current="page">${item}</span>`;
      }
      return `<a class="page-btn page-num" href="${listHref(galleryKey, item)}" aria-label="${item} 페이지">${item}</a>`;
    })
    .join("");

  return `<nav class="pagination" aria-label="페이지 이동">${prev}<div class="page-numbers">${nums}</div>${next}</nav>`;
}

function renderList(
  galleries: GalleryInfo[],
  all: ReportEntry[],
  activeKey: string,
  requestedPage: number,
): void {
  const activeGallery =
    galleries.find((g) => g.key === activeKey) ?? galleries[0];
  const counts: Record<string, number> = {};
  for (const e of all) {
    counts[e.gallery] = (counts[e.gallery] ?? 0) + 1;
  }
  const entries = all.filter((e) => e.gallery === activeGallery.key);
  const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const pageEntries = entries.slice(startIdx, startIdx + PAGE_SIZE);

  const items = pageEntries
    .map(
      (e) => `
      <a class="report-card card" href="/reports/${encodeURIComponent(e.slug)}">
        <time datetime="${e.start_date}">${e.start_date}</time>
        <h2>${escapeHtml(e.title)}</h2>
        <p class="meta">${fmtDate(e.mtime)} · ${Math.round(e.size / 1024)} KB</p>
      </a>
    `,
    )
    .join("");

  const pagination = renderPagination(activeGallery.key, currentPage, totalPages);
  const body = entries.length
    ? `<section class="report-grid">${items}</section>${pagination}`
    : `<section class="empty card">
         <h2>${escapeHtml(activeGallery.name)} 리포트가 없습니다</h2>
         <p>스케줄러가 전날 리포트를 생성할 때까지 기다리거나, 서버에서 수동 작업을 실행하세요.</p>
       </section>`;

  const pageMeta =
    totalPages > 1
      ? ` · <span class="count">${currentPage}</span> / ${totalPages} 페이지`
      : "";

  renderShell(`
    <section class="list-hero">
      <h1>일일 민심 리포트</h1>
      <p>${escapeHtml(activeGallery.name)} · <span class="count">${entries.length}</span>개 보관 중${pageMeta}</p>
    </section>
    ${renderTabs(galleries, activeGallery.key, counts)}
    ${body}
  `);
  document.title = `${activeGallery.short_name} 민심 리포트 · JGI`;
}

function renderReport(slug: string, data: ReportPayload): void {
  const marketLabel = data.market_label ?? "시장 심리";
  let html = DOMPurify.sanitize(
    marked.parse(normalizeGeneratedAt(data.content), {
      gfm: true,
      breaks: true,
    }) as string,
  );
  const gauge =
    data.fear_greed_score !== undefined
      ? renderFearGreedGauge(data.fear_greed_score, marketLabel)
      : "";
  if (gauge) {
    html = html.replace("</h1>", `</h1>\n${gauge}`);
  }
  renderShell(`
    <nav class="breadcrumb"><a href="${listHref(data.gallery)}">← 목록</a></nav>
    <article class="report-body card prose">${html}</article>
  `);
  document.title = `${slug} · JGI`;
}

function renderLoading(): void {
  renderShell(`
    <div class="loading" aria-busy="true" aria-live="polite">
      <div class="skeleton-row"></div>
      <div class="skeleton-row"></div>
      <div class="skeleton-row"></div>
      <p class="visually-hidden">불러오는 중</p>
    </div>
  `);
}

async function boot(): Promise<void> {
  renderLoading();
  const slug = slugFromPath();

  try {
    if (slug) {
      const data = await api<ReportPayload>(
        `/api/reports/${encodeURIComponent(slug)}/json`,
      );
      renderReport(slug, data);
    } else {
      const [galleries, entries] = await Promise.all([
        api<GalleryInfo[]>("/api/galleries"),
        api<ReportEntry[]>("/api/reports"),
      ]);
      const requested = galleryFromQuery();
      const activeKey =
        galleries.find((g) => g.key === requested)?.key ??
        galleries[0]?.key ??
        "krstock";
      renderList(galleries, entries, activeKey, pageFromQuery());
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    renderShell(
      `<section class="error card"><h1>오류</h1><p>${escapeHtml(msg)}</p></section>`,
    );
  }
}

boot();
