boot(() => {
  if (!user) return;
  const box = document.createElement("article");
  box.className = "panel";
  box.style.marginBottom = "35px";
  box.innerHTML =
    '<h3>Find a member</h3><form><label>Username<input required name="handle" placeholder="@astra" maxlength="33"></label><button>View profile</button><output role="status"></output></form><div id="person"></div>';
  main.querySelector("section .grid").after(box);
  submit(box.querySelector("form"), async (f, o) => {
    const result = document.querySelector("#person");
    result.replaceChildren();
    const name = f.get("handle").trim().toLowerCase().replace(/^@/, "");
    const p = check(
      await db
        .from("profiles")
        .select("username,display_name,user_id,bio")
        .eq("username", name)
        .maybeSingle(),
    );
    if (!p) {
      o.textContent = "No profile found.";
      return;
    }
    const badges = await memberBadges(p.user_id);
    o.textContent = "";
    result.innerHTML =
      "<h3>" +
      esc(p.display_name || p.username) +
      "</h3>@" +
      esc(p.username) +
      badges +
      "<p>" +
      esc(p.bio) +
      "</p>";
  });
});
