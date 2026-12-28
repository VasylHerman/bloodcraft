# The game as an icon

Our own page design. Browser behaviour is from web.dev "What does it take to be installable" and public guides
for iPhone, read 2026-12-28; none of it was tried on a real iPhone or Android phone.

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| iPhone | no full screen for pages and no way to install from code, so a button shows the steps as pictures | documented | tests/install.mjs |
| Arrow | Safari 26: bottom right, at the three dots; older Safari: bottom middle; other browsers and landscape: top right | recalled | tests/install.mjs |
| Icon on iPhone | opens the page it was made on, so a shared world's link keeps working; for that the page has no manifest there | recalled | tests/install.mjs |
| Data on iPhone | the icon has its own storage: worlds and the player key of the browser are not in it | recalled | - |
| Chrome and Android | the button appears when the browser offers to install and opens the browser's question | documented | tests/install.mjs |
| Icon there | opens the start menu, which lists the shared worlds; the manifest names no link, as Android sends it to a server | recalled | tests/install.mjs |
| Started from the icon | neither button is shown | our own choice | tests/install.mjs |
| Icon | drawn by `scripts/icon.mjs`, inside the middle that round icons keep | our own | - |
