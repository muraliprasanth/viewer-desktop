# Changelog

<!-- new versions go below this line -->
## 1.0.0 - 2026-12-02
- First release: Electron 45 desktop build of viewer-web as a Linux AppImage.
- Loads only its bundled files over a private app:// protocol; every network request is blocked.
- External https links open in the system browser; no other navigation, pop-ups, webviews or permissions.
- 8 GB JavaScript heap for very large inputs.
