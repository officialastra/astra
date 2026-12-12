boot(async () => {
  page(
    "Notifications",
    '<div class="row"><button id="mark">Mark all as read</button><button id="refresh" class="alt">Refresh</button></div><output id="info" role="status"></output><div id="feed" class="list"></div><button id="more" class="alt">Load more</button>',
  );
  let limit = 25;
  async function load() {
    let rows = check(
      await db
        .from("web_notices")
        .select("*,web_reads(notice_id)")
        .order("created_at", { ascending: false })
        .limit(limit + 1),
    );
    el("more").hidden = rows.length <= limit;
    el("feed").innerHTML =
      rows
        .slice(0, limit)
        .map(
          (n) =>
            '<article class="panel ' +
            (n.web_reads.length ? "" : "unread") +
            '"><div class="row"><b class="badge ' +
            esc(n.source) +
            '">' +
            (n.service_handle === "SYSTEM"
              ? '<a href="community/#system">@SYSTEM</a>'
              : esc(n.source)) +
            "</b><time>" +
            dateOf(n.created_at) +
            '</time></div><p class="lines">' +
            esc(n.body) +
            "</p>" +
            (n.web_reads.length
              ? ""
              : '<button class="alt" data-read="' +
                n.id +
                '">Mark read</button>') +
            "</article>",
        )
        .join("") || "<p>You’re caught up. Notifications will appear here.</p>";
    await refreshCount();
  }
  main.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    b.disabled = true;
    try {
      if (b.id === "more") limit += 25;
      if (b.dataset.read || b.id === "mark") {
        let ids = b.dataset.read
          ? [b.dataset.read]
          : check(
              await db
                .from("web_notices")
                .select("id,web_reads!left(notice_id)")
                .is("web_reads", null),
            ).map((n) => n.id);
        if (ids.length)
          check(
            await db
              .from("web_reads")
              .insert(ids.map((notice_id) => ({ notice_id }))),
          );
      }
      await load();
    } catch (err) {
      el("info").textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
  await load();
});
