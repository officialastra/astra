const badgeTypes = {
  Verified: "✓",
  Creator: "✦",
  "Indie Creator": "◇",
  "Mod Creator": "⚙",
  "Game Creator": "◈",
  Artist: "✎",
  Translator: "文",
  Contributor: "◆",
  "Beta Tester": "β",
  "Bug Hunter": "◎",
  "Community Helper": "✚",
  "Early Supporter": "★",
};
function badgeStrip(role, badges) {
  return (
    '<div class="badges">' +
    [...(role ? [role] : []), ...badges]
      .map(
        (b) =>
          '<span class="badge ' +
          (["Owner", "Admin", "Verified"].includes(b) ? b : "") +
          '">' +
          (b === "Owner" ? "♛" : b === "Admin" ? "⬟" : badgeTypes[b] || "✦") +
          " " +
          esc(b) +
          "</span>",
      )
      .join("") +
    "</div>"
  );
}
async function roleOf(uid) {
  const [o, a] = await Promise.all(
    ["astra_owner", "astra_admins"].map((t) =>
      db.from(t).select("user_id").eq("user_id", uid).maybeSingle(),
    ),
  );
  return check(o) ? "Owner" : check(a) ? "Admin" : "";
}
async function memberBadges(uid) {
  const [role, b] = await Promise.all([
    roleOf(uid),
    db.from("astra_badges").select("badge").eq("user_id", uid).order("badge"),
  ]);
  return badgeStrip(
    role,
    check(b).map((x) => x.badge),
  );
}
async function showProfileAccess() {
  const role = await roleOf(user.id);
  const bar = main.querySelector("section .row");
  if (role)
    bar.insertAdjacentHTML(
      "beforeend",
      '<a class="btn alt" href="admin/">Admin panel</a>',
    );
  if (role === "Owner")
    bar.insertAdjacentHTML(
      "beforeend",
      '<a class="btn" href="owner/">Owner panel</a>',
    );
  const heading = main.querySelector("form h3");
  heading.insertAdjacentHTML("afterend", await memberBadges(user.id));
}
