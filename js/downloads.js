async function downloads() {
  page(
    "Downloads",
    '<div class="list">Checking releases…</div><a class="text" href="' +
      gh +
      '/releases">All GitHub releases ↗</a>',
  );
  let list = main.querySelector(".list");
  try {
    let res = await fetch(
      "https://api.github.com/repos/officialastra/astra/releases?per_page=100",
      { signal: AbortSignal.timeout(8500) },
    );
    if (!res.ok) throw Error();
    let releases = await res.json();
    list.innerHTML = ["Linux", "Windows"]
      .map((os) => {
        let match = (a) =>
          a.state === "uploaded" &&
          a.size > 0 &&
          (os === "Linux" ? /\.(deb|appimage)$/i : /\.exe$/i).test(a.name) &&
          a.browser_download_url.startsWith(gh + "/releases/download/");
        let rel = releases.find((r) => !r.draft && r.assets.some(match));
        return (
          '<div class="panel"><h3>' +
          os +
          "</h3>" +
          (rel
            ? "<p>" +
              esc(rel.tag_name) +
              (rel.prerelease ? " · Pre-release" : "") +
              '</p><div class="row">' +
              rel.assets
                .filter(match)
                .map(
                  (a) =>
                    '<a class="btn" href="' +
                    esc(a.browser_download_url) +
                    '">↓ ' +
                    esc(a.name) +
                    "</a>",
                )
                .join("") +
              "</div>"
            : "<p>" +
              (os === "Linux"
                ? "In development · .deb and .AppImage"
                : "Planned · .exe") +
              "</p>") +
          "</div>"
        );
      })
      .join("");
  } catch {
    list.textContent =
      "Couldn’t check downloads. View the release list on GitHub.";
  }
}
boot(downloads);
