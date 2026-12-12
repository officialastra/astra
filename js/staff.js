const managing = document.body.dataset.page === "owner";
let me,
  selected,
  selectedRole,
  loadNum = 0;
const get = (id) => document.getElementById(id);
async function historyList() {
  const items = check(
    await db
      .from("astra_history")
      .select("*")
      .order("id", { ascending: false })
      .limit(25),
  );
  const admins = check(await db.from("astra_admins").select("user_id"));
  const ids = [
    ...new Set(
      [
        ...items.flatMap((i) => [i.actor, i.target]),
        ...admins.map((a) => a.user_id),
      ].filter(Boolean),
    ),
  ];
  const names = new Map(
    ids.length
      ? check(
          await db
            .from("profiles")
            .select("user_id,username")
            .in("user_id", ids),
        ).map((x) => [x.user_id, "@" + x.username])
      : [],
  );
  const name = (id) => esc(names.get(id) || "Removed account");
  get("roster").innerHTML =
    admins
      .map(
        (x) =>
          '<button class="alt" data-target="' +
          x.user_id +
          '">' +
          name(x.user_id) +
          "</button>",
      )
      .join(" ") || "No admins appointed.";
  get("history").innerHTML =
    items
      .map(
        (i) =>
          '<div class="audit">' +
          name(i.actor) +
          " " +
          esc(i.action.toLowerCase()) +
          " <b>" +
          esc(i.badge) +
          "</b> " +
          (i.action === "Granted" ? "to" : "from") +
          " " +
          name(i.target) +
          "<br><time>" +
          esc(new Date(i.created_at).toLocaleString()) +
          "</time></div>",
      )
      .join("") || "Role and badge changes will appear here.";
}
async function find() {
  let n = ++loadNum,
    q = get("filter").value.trim().toLowerCase().replace(/^@/, "");
  if (!/^[a-z0-9_]{0,32}$/.test(q)) {
    get("results").textContent = "Search by username.";
    return;
  }
  const rows = check(
    await db
      .from("profiles")
      .select("username,display_name,user_id")
      .like("username", q.replaceAll("_", "\\_") + "%")
      .order("username")
      .limit(25),
  );
  if (n !== loadNum) return;
  get("results").innerHTML =
    rows
      .map(
        (m) =>
          '<button class="member" data-target="' +
          m.user_id +
          '"><b>' +
          esc(m.display_name || m.username) +
          "</b><span>@" +
          esc(m.username) +
          "</span></button>",
      )
      .join("") || "No matching profiles.";
}
async function selectMember(id) {
  const panel = get("target");
  panel.textContent = "Loading…";
  selected = null;
  const [p, role, b] = await Promise.all([
    db
      .from("profiles")
      .select("username,display_name")
      .eq("user_id", id)
      .single(),
    roleOf(id),
    db.from("astra_badges").select("badge").eq("user_id", id),
  ]);
  const profile = check(p),
    badges = check(b).map((x) => x.badge);
  selected = { id, username: profile.username };
  selectedRole = role;
  panel.innerHTML =
    "<h3>" +
    esc(profile.display_name || profile.username) +
    "</h3><p>@" +
    esc(profile.username) +
    "</p>" +
    badgeStrip(role, badges);
  if (managing) {
    panel.innerHTML +=
      role === "Owner"
        ? "<p>Owner access is locked to this account.</p>"
        : '<button data-change="Admin">' +
          (role ? "Remove admin access" : "Make admin") +
          "</button>";
  } else if (role && me !== "Owner") {
    panel.innerHTML += "<p>Only the owner can edit staff badges.</p>";
  } else {
    panel.innerHTML +=
      '<p>Choose a badge to grant or remove.</p><div class="badges">' +
      Object.keys(badgeTypes)
        .map(
          (b) =>
            '<button aria-pressed="' +
            badges.includes(b) +
            '" class="alt" data-change="' +
            b +
            '">' +
            (badges.includes(b) ? "− " : "+ ") +
            b +
            "</button>",
        )
        .join("") +
      "</div>";
  }
}
async function change(btn) {
  const { id, username } = selected,
    b = btn.dataset.change,
    remove = managing
      ? selectedRole === "Admin"
      : btn.getAttribute("aria-pressed") === "true";
  if (
    !confirm(
      (remove ? "Remove " : "Grant ") +
        b +
        (remove ? " from @" : " to @") +
        username +
        "?" +
        (managing && !remove
          ? " Admins can award and remove member badges."
          : ""),
    )
  )
    return;
  let table = db.from(managing ? "astra_admins" : "astra_badges"),
    record = managing ? { user_id: id } : { user_id: id, badge: b };
  let result = check(
    await (remove ? table.delete().match(record) : table.insert(record))
      .select("user_id")
      .single(),
  );
  if (result.user_id === id)
    get("notice").textContent =
      b + (remove ? " removed from @" : " granted to @") + username + ".";
  await selectMember(id);
  if (managing) await historyList();
}
boot(async () => {
  me = await roleOf(user.id);
  if (!me || (managing && me !== "Owner")) {
    page(
      "Access restricted",
      "<p>This panel requires " +
        (managing ? "owner" : "staff") +
        ' access.</p><a class="btn" href="account/profile/">Back to profile</a>',
    );
    return;
  }
  page(
    managing ? "Owner panel" : "Admin panel",
    '<div class="row"><a class="text" href="account/profile/">← My profile</a>' +
      (me === "Owner"
        ? '<a class="text" href="' +
          (managing ? "admin/" : "owner/") +
          '">' +
          (managing ? "Admin panel" : "Owner panel") +
          " →</a>"
        : "") +
      '</div><output role="status" id="notice"></output><div class="desk"><article class="panel"><h3>Members</h3><input id="filter" type="search" placeholder="Search username" aria-label="Search username"><div id="results"></div></article><article class="panel" id="target"><h3>' +
      (managing ? "Admin access" : "Profile badges") +
      "</h3><p>Select a member to manage " +
      (managing ? "their admin access." : "their badges.") +
      "</p></article></div>" +
      (managing
        ? '<article class="panel"><h3>Admins</h3><div id="roster"></div><h3>Recent changes</h3><div id="history"></div></article>'
        : ""),
  );
  let timeout,
    busy = false;
  get("filter").oninput = () => {
    clearTimeout(timeout);
    timeout = setTimeout(
      () => find().catch((e) => (get("notice").textContent = e.message)),
      180,
    );
  };
  main.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b || busy) return;
    busy = true;
    get("notice").textContent = "";
    try {
      if (b.dataset.target) await selectMember(b.dataset.target);
      else if (b.dataset.change) await change(b);
    } catch (err) {
      get("notice").textContent = err.message;
    } finally {
      busy = false;
    }
  };
  await find();
  if (managing) await historyList();
});
