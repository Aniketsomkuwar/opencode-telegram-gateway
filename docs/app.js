(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  // ---- Data ----
  const features = [
    {
      icon: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h10"/>',
      title: "Queue, don't collide",
      text: "Prompts queue per session, run in order, and report their position. OpenCode never sees two concurrent prompts.",
    },
    {
      icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>',
      title: "Answer only",
      text: "You get the assistant reply. Tool chatter and progress stay hidden unless you ask for them with /verbose on.",
    },
    {
      icon: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h9"/><path d="m15 18 2 2 4-4"/>',
      title: "Safe delivery",
      text: "Replies split at paragraph and code-fence boundaries, or arrive as a .md document when long. Tables become readable bullets.",
    },
    {
      icon: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 10h8"/><path d="M8 14h5"/>',
      title: "Permission cards",
      text: "Approval requests arrive as buttons with a risk label — read only, changes files, high risk — and auto-deny after a timeout.",
    },
    {
      icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
      title: "Roles",
      text: "Owner, operator, viewer. Only the owner approves \u201cAlways\u201d, changes config, or deletes sessions.",
    },
    {
      icon: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
      title: "Kill switch",
      text: "/lock stops the queue, denies pending approvals, and refuses prompts until you send /unlock.",
    },
    {
      icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
      title: "Secrets stay in",
      text: "Outbound text is scrubbed of tokens, API keys, JWTs, private keys and .env assignments before it reaches Telegram.",
    },
    {
      icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h6"/>',
      title: "Everything is audited",
      text: "Append-only JSONL with rotation: prompts, approvals, deletions and config changes are all recorded.",
    },
    {
      icon: '<path d="M3 12a9 9 0 1 0 9-9"/><path d="M3 3v6h6"/>',
      title: "Survives restarts",
      text: "Atomic state, a single-instance lock, backoff with jitter, and OpenCode re-discovery on 401 or connection loss.",
    },
  ];

  const commandGroups = {
    Sessions: [
      ["/sessions [page]", "Paged list with inline buttons; \u203a marks the current session, + marks running."],
      ["/use <n|id>", "Switch the current session."],
      ["/delete <n|id>", "Delete a session after a confirmation card; owner only."],
      ["/active", "Only running sessions."],
      ["/new [title]", "New session."],
      ["/newdir <path> [title]", "New session bound to a folder."],
      ["/status", "Session, model, agent, cost, lock, queue."],
    ],
    Work: [
      ["plain text", "Prompt for the current session."],
      ["/queue, /clear", "Queue depth, or drop what is waiting."],
      ["/stop", "Interrupt the current turn."],
      ["/model [n], /agent [n]", "List and switch by number or id."],
      ["/compact", "Compact the session context."],
      ["/undo, /redo", "Revert the last turn (files included), or re-run the last prompt."],
      ["/diff [file]", "Changed files, or the patch as a .patch file."],
      ["/todo, /cost", "Latest todo list, session tokens and cost."],
      ["/btw <question>", "Quick side question in a separate session; leaves the work session untouched."],
    ],
    "Ops & automation": [
      ["/health, /ping", "Uptime, OpenCode version and URL, queue depth, pending approvals, last error."],
      ["/help, /commands, /whoami", "Command list; your user id, role and chat."],
      ["/verbose on|off", "Progress line and live tool feed."],
      ["/watch on|off", "Completion ping when any session finishes."],
      ["/schedule in 10m <text>", "Run a prompt later (at 09:30 also works)."],
      ["/cron \"*/30 * * * *\" <text>", "Recurring prompt, persisted across restarts."],
      ["/jobs, /cancel <id>", "Manage scheduled jobs."],
      ["/sendfile <path>", "Send a file back, restricted by an allowlist."],
      ["/remember <text>", "Append a note through your own script."],
      ["/lock, /unlock [pin]", "Kill switch."],
      ["/role <id> owner|operator|viewer", "Owner only."],
      ["/audit [n]", "Owner only, recent audit entries."],
    ],
  };

  const configRows = [
    ["botToken", "required", "BotFather token. TELEGRAM_BOT_TOKEN overrides it and keeps it off disk."],
    ["allowedUserIds", "[]", "Allowlist. Empty denies everyone."],
    ["ownerUserIds", "first allowed", "Owners."],
    ["roles", "{}", "Explicit owner / operator / viewer per user id."],
    ["ownerChatId", "first allowed", "Where pings and scheduled results go."],
    ["verbose", "false", "Progress line plus tool feed."],
    ["progress", "false", "Progress line only."],
    ["surfaceHint", "true", "Prefix Telegram prompts with [surface: telegram] so channel-aware instruction files can route."],
    ["watchAll", "false", "Ping when any session finishes."],
    ["serviceUrl, servicePort", "auto, 45278", "Pin the OpenCode endpoint."],
    ["permissionTimeoutSeconds", "300", "Auto-deny after this long."],
    ["promptTimeoutMinutes", "45", "Stop waiting for a reply."],
    ["queueLimit", "20", "Per-session queue depth."],
    ["maxMessageChars", "4000", "Split threshold, max 4096."],
    ["redact", "true", "Scrub credentials from outbound text."],
    ["rateLimit.perMinute", "20", "Per-user inbound limit."],
    ["inbound", "on, 20 MB", "Files and photos saved to inbox/<chat>/."],
    ["outbound.allowedRoots", "[]", "/sendfile allowlist. Empty means any path."],
    ["stt.command", "none", "Local transcription command for voice notes."],
    ["rememberScript", "none", "Called with -Text / --text for /remember."],
    ["plugin", "none", "Module with onPrompt, onReply, onPermission hooks."],
    ["audit", "audit.jsonl, 5 MB x 5", "Audit trail and rotation."],
    ["webhook", "off", "Loopback-only trigger, see SECURITY.md."],
  ];

  // ---- Toast ----
  const toastEl = $("#toast");
  let toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 2200);
  }

  // ---- Year ----
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // ---- Reveal ----
  const revealEls = $$(".reveal");
  if ("IntersectionObserver" in window && revealEls.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("in"));
  }

  // ---- Features ----
  const featureGrid = $("#featureGrid");
  if (featureGrid) {
    featureGrid.innerHTML = features
      .map(
        (f) =>
          '<article class="card feature-card reveal">' +
          '<div class="icon-tile"><svg viewBox="0 0 24 24" aria-hidden="true">' + f.icon + "</svg></div>" +
          "<h3>" + f.title + "</h3>" +
          "<p>" + f.text + "</p>" +
          "</article>"
      )
      .join("");
    // observe freshly added reveal cards
    const cards = featureGrid.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
      const io2 = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add("in");
              io2.unobserve(e.target);
            }
          });
        },
        { rootMargin: "0px 0px -5% 0px", threshold: 0.05 }
      );
      cards.forEach((c) => io2.observe(c));
    } else {
      cards.forEach((c) => c.classList.add("in"));
    }
  }

  // ---- Command tabs ----
  const tabsEl = $("#cmdTabs");
  const panelEl = $("#cmdPanel");
  const groupNames = Object.keys(commandGroups);

  function renderGroup(name) {
    if (!panelEl) return;
    panelEl.innerHTML = commandGroups[name]
      .map(([cmd, desc]) => '<div class="cmd-row"><code>' + escapeHtml(cmd) + "</code><span>" + desc + "</span></div>")
      .join("");
    $$(".cmd-tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.group === name)));
  }

  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  if (tabsEl) {
    groupNames.forEach((name, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cmd-tab";
      b.setAttribute("role", "tab");
      b.dataset.group = name;
      b.setAttribute("aria-selected", String(i === 0));
      b.textContent = name;
      b.addEventListener("click", () => renderGroup(name));
      tabsEl.appendChild(b);
    });
    renderGroup(groupNames[0]);
  }

  // ---- Config table ----
  const configBody = $("#configBody");
  if (configBody) {
    configBody.innerHTML = configRows
      .map(([k, d, p]) => "<tr><td>" + escapeHtml(k) + "</td><td>" + escapeHtml(d) + "</td><td>" + escapeHtml(p) + "</td></tr>")
      .join("");
  }

  // ---- Copy ----
  async function copyText(text, btn) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      if (btn) {
        const original = btn.dataset.label || btn.textContent;
        btn.dataset.label = original;
        btn.textContent = "Copied";
        btn.classList.add("is-done");
        clearTimeout(btn._t);
        btn._t = setTimeout(() => {
          btn.textContent = original;
          btn.classList.remove("is-done");
        }, 1600);
      }
      toast("Copied to clipboard");
    } catch (_) {
      toast("Couldn't copy — select the text manually");
    }
  }

  const targets = { install: "#code-install", service: "#code-service" };
  $$("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sel = targets[btn.dataset.copy];
      const el = sel ? $(sel) : null;
      if (el) copyText(el.textContent.trim(), btn);
    });
  });
})();
