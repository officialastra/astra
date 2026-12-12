boot(async () => {
  if (isTest) {
    page(
      "Test settings",
      '<p>@TEST has no email, password or sign-in sessions of its own.</p><a class="btn" href="account/profile/">Edit test profile</a>',
    );
    return;
  }
  document.querySelector("#email").textContent = user.email;
  submit(document.querySelector("form"), async (f, o) => {
    if (f.get("new") !== f.get("repeat"))
      throw Error("Passwords do not match.");
    check(
      await db.auth.signInWithPassword({
        email: user.email,
        password: f.get("current"),
      }),
    );
    check(await db.auth.updateUser({ password: f.get("new") }));
    document.querySelector("form").reset();
    o.textContent = "Password changed.";
  });
  await controls();
});
async function controls() {
  let section = main.querySelector("section");
  section.insertAdjacentHTML(
    "beforeend",
    '<article class="panel form"><h3>Sessions</h3><button id="logoutAll" class="alt">Sign out on all devices</button></article><article class="panel form"><h3>Private requests</h3><p>Contact the owner about your account, access to your data, deletion, an appeal or a listing. Never include passwords or keys.</p><form id="request"><textarea name="body" required maxlength="800" aria-label="Private request"></textarea><button>Send request</button><output role="status"></output></form><div id="tickets"></div></article>',
  );
  el("logoutAll").onclick = async () => {
    if (confirm("Sign out everywhere?")) {
      let r = await db.auth.signOut({ scope: "global" });
      if (r.error) alert(r.error.message);
      else go("./");
    }
  };
  async function requests() {
    const rows = check(
      await db
        .from("web_requests")
        .select("*")
        .eq("author", user.id)
        .order("created_at", { ascending: false }),
    );
    el("tickets").innerHTML = rows
      .map(
        (r) =>
          '<div class="audit"><time>' +
          dateOf(r.created_at) +
          "</time><p>" +
          esc(r.body) +
          "</p>" +
          esc(r.response || "Awaiting reply") +
          "</div>",
      )
      .join("");
  }
  submit(el("request"), async (f, o) => {
    check(await db.from("web_requests").insert({ body: f.get("body") }));
    el("request").reset();
    o.textContent = "Sent.";
    await requests();
  });
  await requests();
}
