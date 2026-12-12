function login(create) {
  let title = create ? "Create account" : "Sign in";
  page(
    "",
    '<form class="panel form"><h2>' +
      title +
      '</h2><label>Email<input type="email" name="email" autocomplete="email" required></label><label>Password<input type="password" name="password" minlength="8" placeholder="At least 8 characters" autocomplete="' +
      (create ? "new" : "current") +
      '-password" required></label>' +
      (create
        ? '<label class="tick"><input type="checkbox" required> I agree to the <a class="text" href="terms/">Terms</a> and have read the <a class="text" href="privacy/">privacy policy</a>.</label>'
        : "") +
      "<button>" +
      title +
      '</button><output role="status"></output><a class="text" href="' +
      (create
        ? "account/login/?next=" + next
        : "account/register/?next=" + next) +
      '">' +
      (create ? "Already registered? Sign in" : "Create an Astra account") +
      "</a></form>",
  );
  submit(main.querySelector("form"), async (f, o) => {
    let data = check(
      await db.auth[create ? "signUp" : "signInWithPassword"](
        Object.fromEntries(f),
      ),
    );
    if (data.session) go(target);
    else
      o.textContent =
        "Check your email for a confirmation link. If you already have an account, sign in.";
  });
}

const requested = new URLSearchParams(location.search).get("next") || "";
const next = [
  "inbox",
  "publish",
  "games",
  "mods",
  "library",
  "settings",
  "owner",
  "admin",
].includes(requested)
  ? requested
  : "";
const target =
  {
    inbox: "account/notifications/",
    publish: "publish/",
    games: "games/",
    owner: "owner/",
    admin: "admin/",
    mods: "mods/",
    library: "account/library/",
    settings: "account/settings/",
  }[next] || "account/profile/";
boot(() => {
  if (user) return go(target);
  login(document.body.dataset.page === "register");
});
