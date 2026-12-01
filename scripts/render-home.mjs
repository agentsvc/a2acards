import { CORE_PROTOCOL_BINDINGS } from "../src/lib/a2a-validator.js";

export const CATEGORY_SLUGS = {
  "Coding & Dev": "coding-dev",
  "Data & Research": "data-research",
  "Finance & Ops": "finance-ops",
  "Travel & Commerce": "travel-commerce",
  Enterprise: "enterprise",
  "Creative & Media": "creative-media",
};

const countFormat = new Intl.NumberFormat("en-US");
const crawlDateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderLastCrawl(lastCrawledAt) {
  const date = new Date(lastCrawledAt ?? "");
  if (Number.isNaN(date.getTime())) return "Not yet crawled";
  return `<time datetime="${date.toISOString()}">${crawlDateFormat.format(date)}</time>`;
}

function renderCategoryCards(byCategory) {
  return Object.entries(CATEGORY_SLUGS)
    .map(([category, slug]) => {
      const count = byCategory?.[category] ?? 0;
      const cardLabel = count === 1 ? "card" : "cards";
      return `<li>
        <a href="/categories/${slug}/" class="home-category-link">
          <span class="home-category-name">${escapeHtml(category)}</span>
          <span class="home-category-count">${countFormat.format(count)} ${cardLabel}</span>
        </a>
      </li>`;
    })
    .join("\n");
}

function renderFeaturedAgents(entries) {
  const candidates = entries.filter(
    (entry) =>
      entry.source === "crawled" &&
      entry.v1Valid &&
      entry.health?.status === "online" &&
      typeof entry.slug === "string" &&
      /^[a-z0-9][a-z0-9-]*$/.test(entry.slug)
  );
  const featured = Object.keys(CATEGORY_SLUGS)
    .map((category) => candidates.find((entry) => entry.category === category))
    .filter(Boolean)
    .slice(0, 3);

  if (featured.length === 0) return '<li class="home-agent-empty">No sample cards yet.</li>';

  return featured
    .map((entry) => {
      const bindings = (entry.bindings ?? [])
        .filter((binding) => CORE_PROTOCOL_BINDINGS.includes(binding))
        .map((binding) => (binding === "JSONRPC" ? "JSON-RPC" : binding));
      const skillCount = entry.skillCount ?? 0;
      const skillLabel = `${countFormat.format(skillCount)} ${skillCount === 1 ? "skill" : "skills"}`;
      const provider = entry.organization && entry.organization !== entry.name
        ? `<span class="home-agent-provider">${escapeHtml(entry.organization)}</span>`
        : "";
      return `<li>
        <a href="/cards/${encodeURIComponent(entry.slug)}/" class="home-agent-link">
          <span class="home-agent-category">${escapeHtml(entry.category)}</span>
          <span class="home-agent-name">${escapeHtml(entry.name)}</span>
          ${provider}
          <span class="home-agent-meta">${escapeHtml([...bindings, skillLabel].join(" · "))}</span>
        </a>
      </li>`;
    })
    .join("\n");
}

export function renderHome(template, { total = 0, stats = {}, entries = [] }) {
  const values = {
    card_count: countFormat.format(total),
    v1_count: countFormat.format(stats.v1Compliant ?? 0),
    last_crawl: renderLastCrawl(stats.lastCrawledAt),
    category_cards: renderCategoryCards(stats.byCategory),
    featured_agents: renderFeaturedAgents(entries),
  };

  return template.replace(/\{\{([a-z0-9_]+)\}\}/g, (token, key) =>
    Object.hasOwn(values, key) ? values[key] : token
  );
}
