// Agent Village as a small window on the Mac: the live browser village, without a browser. Build and install it with tools/widget.sh.
import AppKit
import CryptoKit
import ServiceManagement
import WebKit

final class Panel: NSPanel { override var canBecomeKey: Bool { true } }
final class Page: WKWebView { override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true } }
/// Lies over the page's title, so you can drag the window by it. Right-click it for the menu.
final class Handle: NSView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) { window?.performDrag(with: event) }
}

@MainActor final class App: NSObject, NSApplicationDelegate, NSMenuDelegate, WKNavigationDelegate {
    static let size = NSSize(width: 400, height: 550), bar: CGFloat = 36, button: CGFloat = 112
    let panel = Panel(contentRect: NSRect(origin: .zero, size: App.size), styleMask: [.borderless, .resizable, .nonactivatingPanel], backing: .buffered, defer: false)
    let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength), menu = NSMenu()
    var page: Page!
    var behind: Bool { get { UserDefaults.standard.bool(forKey: "behind") } set { UserDefaults.standard.set(newValue, forKey: "behind") } }

    /// The page's own key, made the same way as in server/web.js. It can't approve anything.
    func address(widget: Bool) -> URL? {
        let home = ProcessInfo.processInfo.environment["GADGET_HOME"].map { URL(fileURLWithPath: $0) } ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".config/claude-palmpre-gadget")
        guard let data = try? Data(contentsOf: home.appendingPathComponent("config.json")), let conf = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let secret = conf["approveKey"] as? String else { return nil }
        let key = HMAC<SHA256>.authenticationCode(for: Data("web".utf8), using: SymmetricKey(data: Data(secret.utf8))).map { String(format: "%02x", $0) }.joined().prefix(40)
        return URL(string: "http://127.0.0.1:\(conf["port"] as? Int ?? 8787)/\(widget ? "?widget" : "")#\(key)")
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        let conf = WKWebViewConfiguration(); conf.websiteDataStore = .nonPersistent()
        page = Page(frame: NSRect(origin: .zero, size: App.size), configuration: conf); page.navigationDelegate = self; page.autoresizingMask = [.width, .height]
        let box = NSView(frame: page.frame); box.wantsLayer = true; box.layer?.cornerRadius = 14; box.layer?.masksToBounds = true; box.layer?.backgroundColor = NSColor(red: 0.5, green: 0.82, blue: 0.47, alpha: 1).cgColor
        let handle = Handle(frame: NSRect(x: 0, y: App.size.height - App.bar, width: App.size.width - App.button, height: App.bar)); handle.autoresizingMask = [.width, .minYMargin]; handle.menu = menu
        box.addSubview(page); box.addSubview(handle)
        panel.contentView = box; panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = true; panel.hidesOnDeactivate = false; panel.isReleasedWhenClosed = false; panel.title = "Agent Village"
        panel.minSize = NSSize(width: 384, height: 300); panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        if !panel.setFrameUsingName("village"), let s = NSScreen.main?.visibleFrame { panel.setFrameOrigin(NSPoint(x: s.maxX - App.size.width - 20, y: s.maxY - App.size.height - 20)) }
        panel.setFrameAutosaveName("village")
        status.button?.image = NSImage(systemSymbolName: "house.fill", accessibilityDescription: "Agent Village"); status.menu = menu; menu.delegate = self
        place(); load(); panel.orderFrontRegardless()
        if let file = ProcessInfo.processInfo.environment["VILLAGE_SHOT"] { check(file) }
    }
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { panel.orderFrontRegardless(); return false }

    func place() { panel.level = behind ? NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1) : .floating }
    @objc func load() { if let url = address(widget: true) { page.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData)) } else { missing("Set up Agent Village first. The steps are in its README.") } }
    func missing(_ why: String) {
        page.loadHTMLString("<body style='margin:0;height:100vh;display:grid;place-content:center;background:#2b1f26;color:#fff;font:15px/1.5 system-ui;text-align:center'><p style='max-width:30ch'>\(why)</p>", baseURL: nil)
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in self?.load() }
    }
    func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { if (e as NSError).code != NSURLErrorCancelled { missing("The village server isn't answering. Trying again.") } }
    func webViewWebContentProcessDidTerminate(_ v: WKWebView) { load() }
    func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy { ["127.0.0.1", nil].contains(a.request.url?.host) ? .allow : .cancel }

    func menuNeedsUpdate(_ m: NSMenu) {
        m.removeAllItems()
        func add(_ title: String, _ what: Selector, _ on: Bool = false) { let i = m.addItem(withTitle: title, action: what, keyEquivalent: ""); i.target = self; i.state = on ? .on : .off }
        add(panel.isVisible ? "Hide Village" : "Show Village", #selector(toggle)); add("Keep on Top", #selector(top), !behind); add("Keep on Desktop", #selector(desk), behind)
        m.addItem(.separator()); add("Open in Browser", #selector(browser)); add("Reload", #selector(load)); add("Open at Login", #selector(login), SMAppService.mainApp.status == .enabled)
        m.addItem(.separator()); m.addItem(withTitle: "Quit Agent Village", action: #selector(NSApplication.terminate), keyEquivalent: "q")
    }
    @objc func toggle() { if panel.isVisible { panel.orderOut(nil) } else { panel.orderFrontRegardless() } }
    @objc func top() { behind = false; place(); panel.orderFrontRegardless() }
    @objc func desk() { behind = true; place(); panel.orderFrontRegardless() }
    @objc func browser() { if let url = address(widget: false) { NSWorkspace.shared.open(url) } }
    @objc func login() {
        do { if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() } else { try SMAppService.mainApp.register() } }
        catch { let a = NSAlert(error: error); NSApp.activate(ignoringOtherApps: true); a.runModal() }
    }

    /// For tests: VILLAGE_SHOT=file.png saves a picture of the page, prints what it shows, and quits.
    func check(_ file: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [self] in
            page.evaluateJavaScript("JSON.stringify({agents:state.agents.length,zoom:plan.z,cols:plan.cols,rows:plan.rows,offline:!$('off').hidden,bar:document.querySelector('header').offsetHeight,button:innerWidth-$('who').getBoundingClientRect().left,sideways:document.documentElement.scrollWidth>innerWidth})") { r, e in
                print(r ?? "\(String(describing: e))", "window", self.panel.frame.size, "visible", self.panel.isVisible)
                self.page.takeSnapshot(with: nil) { image, _ in
                    if let t = image?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: file)) }
                    exit(image == nil ? 1 : 0)
                }
            }
        }
    }
}

let app = NSApplication.shared, delegate = MainActor.assumeIsolated { App() }
app.delegate = delegate; app.setActivationPolicy(.accessory); app.run()
