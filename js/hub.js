const el = (id) => document.getElementById(id);
const dateOf = (v) => new Date(v).toLocaleString();
async function headerTools() {
  const bar = document.createElement("div");
  bar.className = "toolbar";
  ac.before(bar);
  bar.append(ac);
  if (user) {
    bar.insertAdjacentHTML(
      "afterbegin",
      '<a class="bell" aria-label="Notifications" href="account/notifications/"><svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.8"><path d="M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 3 4 0"/></svg><b id="count"></b></a>',
    );
    if (isTest) {
      ac.textContent = "@TEST";
      bar.insertAdjacentHTML(
        "beforeend",
        '<button id="resetTest" class="alt">Reset test data</button><button id="backOwner">Switch back to owner</button>',
      );
      el("backOwner").onclick = exitTest;
      el("resetTest").onclick = () => {
        if (confirm("Clear test data in this tab?")) {
          sessionStorage.removeItem("astra.sandbox");
          location.reload();
        }
      };
      document
        .querySelector("header")
        .insertAdjacentHTML(
          "afterend",
          '<div class="siteNotice">@TEST · Website only · Changes stay in this tab</div>',
        );
    }
    const role = await roleOf(user.id);
    if (role)
      bar.insertAdjacentHTML(
        "afterbegin",
        '<a class="stafflink" href="admin/">Admin panel</a>',
      );
    if (role === "Owner")
      bar.insertAdjacentHTML(
        "afterbegin",
        '<a class="stafflink" href="owner/">Owner panel</a>',
      );
    if (role === "Owner" && actingSystem()) {
      bar.insertAdjacentHTML(
        "afterend",
        '<div class="row" id="asSystem"><a class="text" href="owner/?tab=system">Messaging as @SYSTEM</a><button class="alt" id="leaveSystem">Switch back to owner</button></div>',
      );
      el("leaveSystem").onclick = leaveSystem;
    } else sessionStorage.removeItem("astra.sender");
    refreshCount().catch(console.error);
    setInterval(() => {
      if (!document.hidden) refreshCount().catch(console.error);
    }, 60000);
  }
  let c = check(await db.from("web_controls").select("banner").single());
  if (c.banner)
    document
      .querySelector("header")
      .insertAdjacentHTML(
        "afterend",
        '<div class="siteNotice">' + esc(c.banner) + "</div>",
      );
}
async function refreshCount() {
  let r = await db
    .from("web_notices")
    .select("id,web_reads!left(notice_id)", { count: "exact", head: true })
    .is("web_reads", null);
  check(r);
  if (el("count"))
    el("count").textContent = r.count > 99 ? "99+" : r.count || "";
}
function listing(x) {
  const url = new URL(x.url);
  return (
    '<div class="panel"><small>' +
    esc(x.kind) +
    " · " +
    esc(x.state) +
    "</small><h3>" +
    esc(x.title) +
    "</h3><p>@" +
    esc(x.profiles?.username) +
    " · " +
    esc(x.version) +
    " " +
    esc(x.game) +
    '</p><p class="lines">' +
    esc(x.description) +
    "</p>" +
    (url.protocol === "https:"
      ? '<a class="text" target="_blank" rel="noopener noreferrer nofollow ugc" href="' +
        esc(url.href) +
        '">' +
        esc(url.hostname) +
        " ↗</a>"
      : "") +
    "</div>"
  );
}
async function setPost(id, state) {
  if (!confirm(state + " — confirm this listing change?")) return false;
  check(
    await db
      .from("web_posts")
      .update({ state })
      .eq("id", id)
      .select("id")
      .single(),
  );
  return true;
}
function contactForm(container, title, recipient) {
  const system = actingSystem();
  container.insertAdjacentHTML(
    "beforeend",
    '<form class="compose"><h3>' +
      esc(title) +
      (system ? " · @SYSTEM" : "") +
      '</h3><textarea name="body" aria-label="Message" maxlength="600" required placeholder="Write a notification"></textarea><button>Send notification</button><output role="status"></output></form>',
  );
  let form = container.lastElementChild;
  submit(form, async (f, o) => {
    if (
      !confirm(
        (recipient ? "Send to the selected member" : "Send to all members") +
          (system ? " as @SYSTEM?" : "?"),
      )
    ) {
      o.textContent = "Cancelled";
      return;
    }
    check(
      await db.from("web_notices").insert({
        recipient,
        body: f.get("body"),
        ...(system ? { service_handle: "SYSTEM" } : {}),
      }),
    );
    form.reset();
    o.textContent = "Sent.";
  });
}
// This tab's sender preference never grants a role. Postgres authorizes every send.
function actingSystem() {
  return !!user && sessionStorage.getItem("astra.sender") === user.id;
}
function leaveSystem() {
  sessionStorage.removeItem("astra.sender");
  go("owner/");
}
db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") sessionStorage.removeItem("astra.sender");
});
// Refresh the visible sender when Back restores an older form.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
