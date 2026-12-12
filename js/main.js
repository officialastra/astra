const main = document.querySelector("main"),
  ac = document.querySelector("#account"),
  root = document.querySelector("base").href;
const go = (route) => location.assign(new URL(route, root));
let user,
  avatarURL,
  serial = 1;
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
function page(title, html) {
  main.innerHTML =
    '<section class="wrap"><small>Astra Studios</small><h2>' +
    title +
    "</h2>" +
    html +
    "</section>";
}
function check(r) {
  if (r.error) throw r.error;
  return r.data;
}
function submit(form, fn) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    let b = form.querySelector("button"),
      o = form.querySelector("output");
    b.disabled = true;
    o.textContent = "Working…";
    try {
      await fn(new FormData(form), o);
    } catch (err) {
      o.textContent =
        err.code === "23505" ? "Username taken. Choose another." : err.message;
    } finally {
      b.disabled = false;
    }
  };
}

async function boot(run) {
  try {
    user = check(await db.auth.getSession()).session?.user;
    if (sessionStorage.getItem("astra.test")) {
      if (
        user &&
        sessionStorage.getItem("astra.test") === user.id &&
        (await roleOf(user.id)) === "Owner"
      ) {
        const { testClient } = await import("./test-client.js?v=6");
        user = { id: "local-web-test", email: "Website test account" };
        db = testClient();
        isTest = true;
        window.addEventListener("pageshow", (event) => {
          if (event.persisted) location.reload();
        });
      } else clearTest();
    }
    if (user) {
      ac.href = "account/profile/";
      ac.textContent = "Account";
    }
    if (document.body.dataset.private && !user) {
      location.replace(
        new URL("account/login/?next=" + document.body.dataset.private, root),
      );
      return;
    }
    headerTools().catch(console.error);
    await run?.();
  } catch (err) {
    page(
      "Unable to load",
      "<p>" + esc(err.message) + '</p><a class="btn" href="./">Overview</a>',
    );
  }
}
db.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") {
    clearTest();
    setTimeout(() => go("./"), 0);
  }
});
function clearTest() {
  sessionStorage.removeItem("astra.test");
  sessionStorage.removeItem("astra.sandbox");
}
function exitTest() {
  clearTest();
  go("owner/");
}
