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
          (i.action === "Granted" || i.action === "Sent" ? "to" : "from") +
          " " +
          (i.badge === "@SYSTEM announcement"
            ? "all members"
            : name(i.target)) +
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
  await memberControls(panel, id, role);
}
// Staff member tools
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
  if (managing) {
    const nav = get("notice").previousElementSibling;
    nav.insertAdjacentHTML(
      "beforeend",
      '<a class="btn alt" href="owner/?tab=system">System account</a> <a class="btn alt" href="owner/?tab=test">Test account</a>',
    );
    if (new URLSearchParams(location.search).get("tab") === "system")
      return systemTab();
    if (new URLSearchParams(location.search).get("tab") === "test") {
      page(
        "Test account",
        '<a class="text" href="owner/">← Owner panel</a><div class="desk"><article class="panel"><h3>@TEST</h3><p>Website only · Standard member</p><button id="enterTest">Log in as @TEST</button></article><article class="panel"><h3>Private testing</h3><p>Try profiles, publishing and notifications in this tab. Changes stay in this browser. Switching back clears your test data.</p></article></div>',
      );
      get("enterTest").onclick = () => {
        clearTest();
        sessionStorage.removeItem("astra.sender");
        sessionStorage.setItem("astra.test", user.id);
        go("account/profile/");
      };
      return;
    }
  }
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
  await staffTools();
});
async function memberControls(panel, id, role) {
  if (!role) {
    let limit = check(
      await db.from("web_limits").select("*").eq("user_id", id).maybeSingle(),
    );
    panel.insertAdjacentHTML(
      "beforeend",
      '<div class="compose"><h3>Publishing access</h3><p>' +
        esc(limit?.reason || "Submissions allowed") +
        '</p><button class="alt" id="restrict">' +
        (limit ? "Restore publishing" : "Pause publishing") +
        "</button></div>",
    );
    get("restrict").onclick = async () => {
      try {
        if (limit) {
          if (!confirm("Restore publishing access?")) return;
          check(
            await db
              .from("web_limits")
              .delete()
              .eq("user_id", id)
              .select()
              .single(),
          );
        } else {
          let reason = prompt(
            "Why are submissions being paused? The member will see this reason.",
          );
          if (!reason?.trim()) return;
          check(await db.from("web_limits").insert({ user_id: id, reason }));
        }
        if (selected?.id === id) await selectMember(id);
        if (managing) await historyList();
      } catch (e) {
        get("notice").textContent = e.message;
      }
    };
  }
  if (id !== user.id) contactForm(panel, "Notify member", id);
}
async function staffTools() {
  const area = document.createElement("div");
  area.className = "extras";
  main.querySelector(".desk").after(area);
  if (managing) {
    const c = check(await db.from("web_controls").select("*").single());
    area.innerHTML =
      '<article class="panel"><h3>Website controls</h3><form id="controls"><label>Public banner · leave blank to hide<input name="banner" maxlength="240" value="' +
      esc(c.banner) +
      '"></label><label class="tick"><input type="checkbox" name="games" ' +
      (c.games_open ? "checked" : "") +
      '> Accept game submissions</label><label class="tick"><input type="checkbox" name="mods" ' +
      (c.mods_open ? "checked" : "") +
      '> Accept mod submissions</label><button>Save website settings</button><output role="status"></output></form></article><article class="panel" id="broadcast"></article><article class="panel"><h3>Private account requests</h3><div id="requests"></div></article>';
    submit(get("controls"), async (f, o) => {
      check(
        await db
          .from("web_controls")
          .update({
            banner: f.get("banner"),
            games_open: f.has("games"),
            mods_open: f.has("mods"),
          })
          .eq("id", 1)
          .select()
          .single(),
      );
      o.textContent = "Saved.";
      location.reload();
    });
    contactForm(get("broadcast"), "Notify all members", null);
    const requests = check(
      await db
        .from("web_requests")
        .select("*")
        .is("response", null)
        .order("created_at"),
    );
    get("requests").textContent = requests.length ? "" : "No open requests.";
    for (const x of requests) {
      let form = document.createElement("form");
      form.className = "compose";
      form.innerHTML =
        "<time>" +
        dateOf(x.created_at) +
        " · " +
        esc(x.author) +
        '</time><p class="lines">' +
        esc(x.body) +
        '</p><label>Reply<textarea required maxlength="600" name="reply"></textarea></label><button>Reply and close</button><output role="status"></output>';
      get("requests").append(form);
      submit(form, async (f, o) => {
        check(
          await db
            .from("web_requests")
            .update({ response: f.get("reply") })
            .eq("id", x.id)
            .select()
            .single(),
        );
        form.replaceWith("Reply sent.");
      });
    }
  } else {
    area.innerHTML =
      '<h3>Submission review</h3><p>Check the project page and <a class="text" href="guidelines/">publishing guidelines</a> before approval.</p><div id="queue"></div>';
    let rows = check(
      await db
        .from("web_posts")
        .select("*,profiles(username)")
        .in("state", ["Pending", "Published"])
        .order("state")
        .order("created_at"),
    );
    get("queue").textContent = rows.length
      ? ""
      : "No pending or published listings.";
    for (const x of rows) {
      let box = document.createElement("article");
      box.className = "review";
      box.innerHTML = listing(x);
      get("queue").append(box);
      if (x.author === user.id && me !== "Owner") {
        box.append("Another reviewer must handle this listing.");
        continue;
      }
      for (const state of x.state === "Pending"
        ? ["Published", "Changes requested"]
        : ["Unpublished"]) {
        let button = document.createElement("button");
        button.textContent =
          state === "Published"
            ? "Approve and publish"
            : state === "Unpublished"
              ? "Unpublish"
              : "Request changes";
        button.onclick = async () => {
          try {
            if (await setPost(x.id, state)) location.reload();
          } catch (err) {
            alert(err.message);
          }
        };
        box.append(button);
      }
      contactForm(box, "Message the creator", x.author);
    }
  }
}
async function systemTab() {
  const profile = check(
    await db
      .from("astra_service_accounts")
      .select("*")
      .eq("handle", "SYSTEM")
      .single(),
  );
  const active = actingSystem();
  page(
    "System account",
    '<div class="row"><a class="text" href="owner/">← Owner panel</a><a class="text" href="admin/">Admin panel</a></div><div class="desk"><article class="panel"><h3>@SYSTEM</h3><span class="badge Verified">✓ Official</span> <span class="badge">Automated</span><p class="lines">' +
      esc(profile.bio) +
      '</p><button id="switchActor">' +
      (active ? "Switch back to owner" : "Log in as @SYSTEM") +
      '</button></article><article class="panel" id="sysCompose"></article></div><div id="sysBio"></div>',
  );
  get("switchActor").onclick = active
    ? leaveSystem
    : () => {
        sessionStorage.setItem("astra.sender", user.id);
        location.reload();
      };
  if (!active) {
    get("sysCompose").innerHTML =
      "<h3>System announcements</h3><p>Switch to @SYSTEM to send inbox announcements or update its profile. You’ll stay signed in as owner.</p>";
    return;
  }
  contactForm(get("sysCompose"), "Announce to all members", null);
  get("sysCompose").insertAdjacentHTML(
    "beforeend",
    '<p>For a private notification, select a member in the <a class="text" href="owner/">Owner panel</a>.</p>',
  );
  get("sysBio").innerHTML =
    '<form class="panel"><h3>System profile</h3><label>Bio<textarea required name="bio" maxlength="300">' +
    esc(profile.bio) +
    '</textarea></label><button>Save bio</button><output role="status"></output></form>';
  submit(get("sysBio").querySelector("form"), async (f, o) => {
    check(
      await db
        .from("astra_service_accounts")
        .update({ bio: f.get("bio") })
        .eq("handle", "SYSTEM")
        .select("handle")
        .single(),
    );
    location.reload();
  });
}
